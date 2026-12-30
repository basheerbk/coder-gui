import fs from 'fs';
import path from 'path';
import {webcrypto} from 'crypto';

// esptool-js against pretend boards: `signals: false` is a board or laptop where DTR and RTS do nothing.
let mockWritten;
let mockTries;
const mockWait = ms => new Promise(resolve => setTimeout(resolve, ms));
jest.mock('esptool-js', () => ({
    ClassicReset: class {},
    UsbJtagSerialReset: class {},
    Transport: class {
        constructor (port) {
            this.port = port;
        }
        disconnect () {
            return Promise.resolve();
        }
    },
    ESPLoader: class {
        constructor ({transport}) {
            this.port = transport.port;
        }
        async main () {
            mockTries += 1;
            // Measured with the real esptool-js: 27 s until it gives up.
            for (let waited = 0; !this.port.flashing && !this.port.signals; waited += 100) {
                if (this.port.gone) throw new Error('The device has been lost.');
                if (waited >= 27000) throw new Error('Failed to connect with the device');
                await mockWait(100);
            }
            await mockWait(1500);
            this.chip = {CHIP_NAME: this.port.chip || 'ESP32-S3'};
            return this.chip.CHIP_NAME;
        }
        async writeFlash () {
            for (let i = 0; i < 100; i++) {
                if (this.port.gone) throw new Error('The device has been lost.');
                await mockWait(100);
            }
            mockWritten.push(this.port);
        }
        writeReg () {
            return Promise.resolve();
        }
    }
}));
jest.mock('../../../src/lib/web-serial/supported-browsers', () => ({isWebSerialSupported: () => true}));

if (!global.crypto || !global.crypto.subtle) {
    global.crypto = webcrypto;
}
if (typeof global.atob === 'undefined') {
    global.atob = text => Buffer.from(text, 'base64').toString('binary');
    global.btoa = text => Buffer.from(text, 'binary').toString('base64');
}

const {default: board} = require('../../../src/beginner-studio/domain/board');
const {friendlyUpload} = require('../../../src/beginner-studio/domain/friendlyUpload');
const {WRONG_BOARD} = require('../../../src/beginner-studio/micropython/boardInfo');
const {HOLD_BOOT} = require('../../../src/beginner-studio/micropython/holdBoot');
const {installFirmware, loadBundledFirmware} = require('../../../src/beginner-studio/micropython/installFirmware');
const {closePort, getPort, requestAndOpenPort} = require('../../../src/lib/web-serial/web-serial-port');

const handlers = {connect: [], disconnect: []};
const serial = {
    addEventListener: (type, fn) => handlers[type].push(fn),
    requestPort: () => Promise.resolve(serial.next)
};
const emit = (type, port) => handlers[type].forEach(fn => fn({type, target: port}));
const makePort = more => Object.assign({
    readable: null,
    writable: null,
    getInfo: () => ({usbVendorId: 0x303A, usbProductId: 0x1001}),
    open: () => Promise.resolve(),
    close: () => Promise.resolve()
}, more);

let now;
let nowSpy;
const tick = async ms => {
    for (let done = 0; done < ms; done += 50) {
        for (let i = 0; i < 12; i++) {
            await Promise.resolve();
        }
        now += 50;
        jest.runTimersToTime(50);
    }
    for (let i = 0; i < 30; i++) {
        await Promise.resolve();
    }
};
const leave = port => {
    port.gone = true;
    emit('disconnect', port);
};
// BOOT and RESET by hand: half a second off USB, then back in its flashing mode as a new port.
const bootAndReset = async (port, more) => {
    leave(port);
    await tick(500);
    const back = makePort(Object.assign({flashing: true}, more));
    emit('connect', back);
    return back;
};

let told;
let result;
const install = async port => {
    serial.next = port;
    const opened = requestAndOpenPort(115200);
    await tick(300);
    await opened;
    told = [];
    result = null;
    installFirmware(port, text => told.push(text)).then(
        on => {
            result = {on};
        },
        err => {
            result = {err: err.message};
        }
    );
    await tick(50);
};
const last = () => told[told.length - 1];

beforeAll(async () => {
    const file = path.resolve(__dirname, '../../..', board.firmware.url.replace(/^\//, ''));
    const bin = fs.readFileSync(file);
    global.fetch = () => Promise.resolve({ok: true, arrayBuffer: () => Promise.resolve(new Uint8Array(bin).buffer)});
    await loadBundledFirmware();
});
beforeEach(() => {
    mockWritten = [];
    mockTries = 0;
    now = 1000000;
    nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
    Object.defineProperty(navigator, 'serial', {value: serial, configurable: true});
    jest.useFakeTimers();
});
afterEach(async () => {
    jest.useRealTimers();
    nowSpy.mockRestore();
    await closePort();
});

test('a board that takes the signals: no BOOT, one try', async () => {
    const port = makePort({signals: true});
    await install(port);
    await tick(15000);
    expect(result).toEqual({on: port});
    expect(told).not.toContain(HOLD_BOOT);
    expect(mockTries).toBe(1);
});

test('the signals do nothing: it asks for BOOT and RESET within 7 seconds, then goes on with the board that came back', async () => {
    const port = makePort();
    await install(port);
    await tick(5000);
    expect(told).not.toContain(HOLD_BOOT);
    await tick(2000);
    expect(last()).toBe(HOLD_BOOT);
    const back = await bootAndReset(port);
    await tick(1000);
    expect(last()).not.toBe(HOLD_BOOT);
    await tick(15000);
    expect(mockWritten).toEqual([back]);
    expect(result).toEqual({on: back});
    expect(getPort()).toBe(back);
});

test('BOOT and RESET can also come a minute later', async () => {
    const port = makePort();
    await install(port);
    await tick(70000);
    expect(mockTries).toBe(1);
    expect([last(), result]).toEqual([HOLD_BOOT, null]);
    const back = await bootAndReset(port);
    await tick(15000);
    expect(result).toEqual({on: back});
});

test('RESET without BOOT: it asks again', async () => {
    const port = makePort();
    await install(port);
    await tick(8000);
    const again = await bootAndReset(port, {flashing: false});
    await tick(8000);
    expect(last()).toBe(HOLD_BOOT);
    const back = await bootAndReset(again);
    await tick(15000);
    expect(result).toEqual({on: back});
});

test('nobody does it: the error says what to do', async () => {
    await install(makePort());
    await tick(125000);
    const {text} = friendlyUpload({phase: 'error', message: result.err, supported: true});
    expect(text).toMatch(/Hold BOOT on the board, press RESET once.*Then try again/);
    expect(mockWritten).toEqual([]);
});

test('a board that this browser does not see again has to be chosen again', async () => {
    const port = makePort();
    await install(port);
    await tick(8000);
    leave(port);
    await tick(12000);
    const {text} = friendlyUpload({phase: 'error', message: result.err, supported: true});
    expect(text).toMatch(/not on USB any more.*USB JTAG/);
});

test('a board that starts again while it is written: from the start, on its new port', async () => {
    const port = makePort({signals: true});
    await install(port);
    await tick(5000);
    leave(port);
    // Some laptops take a while to find it.
    await tick(6000);
    const back = makePort({signals: true});
    emit('connect', back);
    await tick(16000);
    expect(mockWritten).toEqual([back]);
    expect(result).toEqual({on: back});
});

test('another chip is refused at once', async () => {
    await install(makePort({signals: true, chip: 'ESP32-C3'}));
    await tick(5000);
    expect(result).toEqual({err: WRONG_BOARD});
    expect([mockTries, mockWritten]).toEqual([1, []]);
});
