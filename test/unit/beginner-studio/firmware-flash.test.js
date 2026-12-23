/* eslint-disable class-methods-use-this */
let mockSteps;
let mockChip;

jest.mock('esptool-js', () => ({
    ClassicReset: class {},
    UsbJtagSerialReset: class {},
    Transport: class {
        setDTR (on) {
            mockSteps.push(`DTR ${on}`);
            return Promise.resolve();
        }
        setRTS (on) {
            mockSteps.push(`RTS ${on}`);
            return Promise.resolve();
        }
        disconnect () {
            mockSteps.push('closed');
            return Promise.resolve();
        }
    },
    ESPLoader: class {
        main () {
            mockSteps.push('connected');
            this.chip = {CHIP_NAME: mockChip};
            return Promise.resolve(`${mockChip} (revision v0.2)`);
        }
        writeFlash ({fileArray}) {
            mockSteps.push(`written ${fileArray.map(file => file.address.toString(16)).join()}`);
            return Promise.resolve();
        }
        writeReg (address, value) {
            mockSteps.push(`reg ${(address >>> 0).toString(16)}=${value.toString(16)}`);
            // The chip restarts before it can lock its watchdog again.
            return value ? Promise.resolve() : Promise.reject(new Error('The device has been lost.'));
        }
        after () {
            mockSteps.push('after');
            return Promise.resolve();
        }
    }
}));

if (typeof global.atob === 'undefined') {
    global.atob = text => Buffer.from(text, 'base64').toString('binary');
}

const {flashEspImagesOnPort} = require('../../../src/lib/web-serial/esptool-flash');

const port = usbVendorId => ({getInfo: () => ({usbVendorId}), readable: null, writable: null});
const OWN_USB = 0x303A;
const CH340 = 0x1A86;

const image = (address, first) => ({address, data: Buffer.from([first, 0, 0, 0]).toString('base64'), name: 'part'});
const images = at => [image(at, 0xE9), image(0xe000, 0xFF), image(0x10000, 0xE9)];

const WATCHDOG = [
    'reg 600080b0=50d83aa1', 'reg 6000809c=7d0', 'reg 60008098=d0000102', 'reg 600080b0=0'
];
const SIGNALS = ['after', 'DTR false', 'RTS true', 'RTS false', 'DTR true'];

beforeEach(() => {
    mockSteps = [];
    mockChip = 'ESP32-S3';
});

const forChip = at => jest.fn(name => {
    mockSteps.push(`asked for ${name}`);
    return Promise.resolve({images: images(at)});
});

describe('writing the firmware the chip needs', () => {
    test('an ESP32-S3 on its own USB: chip first, then the images, then its watchdog restarts it', async () => {
        await flashEspImagesOnPort(port(OWN_USB), {forChip: forChip(0)});
        expect(mockSteps).toEqual(
            ['connected', 'asked for ESP32-S3', 'written 0,e000,10000'].concat(WATCHDOG, ['closed']));
    });

    test('a board with a USB-serial chip is restarted by the signals', async () => {
        mockChip = 'ESP32';
        await flashEspImagesOnPort(port(CH340), {forChip: forChip(0x1000)});
        expect(mockSteps).toEqual(
            ['connected', 'asked for ESP32', 'written 1000,e000,10000'].concat(SIGNALS, ['closed']));
    });

    [[OWN_USB, 'ESP32-S3', WATCHDOG], [CH340, 'ESP32', SIGNALS], [OWN_USB, 'ESP32-C3', SIGNALS]]
        .forEach(([vendor, chip, restart]) =>
            test(`a refusal writes nothing, tries once and lets the ${chip} run its program again`, async () => {
                mockChip = chip;
                const refuse = jest.fn(() => Promise.reject(new Error('This board is not a TinkerBit board.')));
                const err = await flashEspImagesOnPort(port(vendor), {forChip: refuse}).then(() => null, e => e);
                expect(err.message).toBe('This board is not a TinkerBit board.');
                expect(refuse).toHaveBeenCalledTimes(1);
                expect(mockSteps).toEqual(['connected'].concat(restart, ['closed']));
            }));

    test('images that were chosen before (Arduino) are written as before', async () => {
        await flashEspImagesOnPort(port(OWN_USB), {images: images(0)});
        expect(mockSteps).toEqual(['connected', 'written 0,e000,10000'].concat(SIGNALS, ['closed']));
    });
});
