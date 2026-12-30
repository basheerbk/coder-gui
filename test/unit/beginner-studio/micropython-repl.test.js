/* eslint-disable no-control-regex */
import {TextDecoder as UtilDecoder, TextEncoder as UtilEncoder} from 'util';

jest.mock('../../../src/lib/web-serial/esptool-flash', () => ({flashEspImagesOnPort: jest.fn()}));

if (typeof global.TextEncoder === 'undefined') {
    global.TextEncoder = UtilEncoder;
    global.TextDecoder = UtilDecoder;
}
if (typeof global.btoa === 'undefined') {
    global.btoa = text => Buffer.from(text, 'binary').toString('base64');
}

const {createHash, webcrypto} = require('crypto');
const fs = require('fs');
const path = require('path');
const {flashEspImagesOnPort} = require('../../../src/lib/web-serial/esptool-flash');
const {ReplLink, lastLine} = require('../../../src/beginner-studio/micropython/replLink');
const {CONFIG_PATH, NoMicroPythonError, STAMP_PATH, checkBoard, installLibrary, uploadMicroPython} =
    require('../../../src/beginner-studio/micropython/upload');
const {firmwareImages, forgetBundledFirmware, installFirmware} =
    require('../../../src/beginner-studio/micropython/installFirmware');
const {default: studioBoard} = require('../../../src/beginner-studio/domain/board');
const {FIRMWARE_API, WRONG_BOARD} = require('../../../src/beginner-studio/micropython/boardInfo');
const {friendlyUpload} = require('../../../src/beginner-studio/domain/friendlyUpload');

if (!global.crypto || !global.crypto.subtle) {
    global.crypto = webcrypto;
}

const ROM_HELLO = 'ESP-ROM:esp32s3-20210327\r\nBuild:Mar 27 2021\r\nrst:0x15 (USB_UART_CHIP_RESET),';
const ROM_TEXT = `${ROM_HELLO}boot:0x8 (SPI_FAST_FLASH_BOOT)\r\n`;
const ROM_WAITING_TEXT = `${ROM_HELLO}boot:0x0 (DOWNLOAD(USB/UART0))\r\nwaiting for download\r\n`;

/**
 * A TinkerBit ESP32-S3 with MicroPython behind a Web Serial port: friendly and raw REPL, files, soft
 * reset, and boot.py's TB_SAFE answer after a hard reset. `micropython: false` is a board with an
 * Arduino program; `rom: false` is a board that prints nothing after a reset; `fw: 'tinkerbit'` has the
 * TinkerBit firmware with library API `api`. On Windows RTS reaches the chip only together with the
 * next DTR; elsewhere (`rtsAtOnce`) it does so by itself. `waiting` is a board that started with BOOT
 * held, which the signals cannot change. `machine` is what MicroPython calls the board and `chipName`
 * what esptool finds.
 */
class FakeBoard {
    constructor ({micropython = true, deaf = false, rom = true, machine = 'TinkerBit ESP32-S3 with ESP32S3',
        files = {}, fw = 'stock', api = FIRMWARE_API, rtsAtOnce = false, waiting = false,
        chipName = 'ESP32-S3'} = {}) {
        this.micropython = micropython;
        this.deaf = deaf;
        this.rom = rom;
        this.rtsAtOnce = rtsAtOnce;
        this.waiting = waiting;
        this.chipName = chipName;
        this.machine = machine;
        this.fw = fw;
        this.api = api;
        this.files = Object.assign({}, files);
        // The exact bytes of each file written over the REPL (files holds them as text).
        this.raw = {};
        this.mode = 'running';
        this.code = '';
        this.line = '';
        this.ran = [];
        this.rts = true;
        this.chip = {dtr: true, rts: true};
        this.pending = [];
        this.reading = null;
        this.cancelled = false;
        this.opened = null;
        this.readable = {getReader: () => this.reader()};
        this.writable = {getWriter: () => ({write: data => this.receive(data), releaseLock: () => {}})};
    }

    getInfo () {
        return {usbVendorId: 0x303A, usbProductId: 0x1001};
    }

    reader () {
        this.cancelled = false;
        return {
            read: () => {
                if (this.pending.length) {
                    return Promise.resolve({value: this.pending.shift(), done: false});
                }
                if (this.cancelled) {
                    return Promise.resolve({done: true});
                }
                return new Promise(resolve => {
                    this.reading = resolve;
                });
            },
            cancel: () => {
                this.cancelled = true;
                if (this.reading) {
                    this.reading({done: true});
                    this.reading = null;
                }
                return Promise.resolve();
            },
            releaseLock: () => {}
        };
    }

    emit (text) {
        const value = new TextEncoder().encode(text);
        if (this.reading) {
            this.reading({value, done: false});
            this.reading = null;
        } else {
            this.pending.push(value);
        }
    }

    // Chrome sets DTR before RTS when both are in one call.
    setSignals (s) {
        const wasReset = this.chip.rts && !this.chip.dtr;
        if ('dataTerminalReady' in s) {
            this.chip = {dtr: s.dataTerminalReady, rts: this.rts};
        }
        if ('requestToSend' in s) {
            this.rts = s.requestToSend;
            this.chip.rts = this.rtsAtOnce ? this.rts : this.chip.rts;
        }
        if (wasReset && !this.chip.rts) {
            this.boot();
        }
        return Promise.resolve();
    }

    boot () {
        this.deaf = false;
        this.mode = this.micropython ? 'booting' : 'running';
        this.line = '';
        if (this.waiting) {
            this.mode = 'running';
            this.deaf = true;
            this.emit(ROM_WAITING_TEXT);
        } else if (this.rom) {
            this.emit(ROM_TEXT);
        }
    }

    // What esptool leaves behind: the TinkerBit firmware at its prompt. A board that had
    // MicroPython keeps its disk; one that ran Arduino gets a freshly formatted one.
    installMicroPython () {
        if (!this.micropython) {
            this.files = {};
        }
        this.micropython = true;
        this.waiting = false;
        this.deaf = false;
        this.fw = 'tinkerbit';
        this.api = FIRMWARE_API;
        this.mode = 'friendly';
        this.emit('MicroPython v1.24.1 on 2024-11-29; TinkerBit ESP32-S3 with ESP32S3\r\n>>> ');
    }

    receive (data) {
        const text = new TextDecoder().decode(data);
        for (const ch of text) {
            this.byte(ch);
        }
        return Promise.resolve();
    }

    byte (ch) {
        if (!this.micropython) {
            return;
        }
        if (this.mode === 'booting') {
            this.line += ch;
            if (this.line.endsWith('TB_SAFE\n')) {
                this.emit('TB_SAFE_OK\r\n>>> ');
                this.mode = 'friendly';
            }
            return;
        }
        if (this.mode === 'running') {
            if (ch === '\x03' && !this.deaf) {
                this.emit('\r\nKeyboardInterrupt\r\n>>> ');
                this.mode = 'friendly';
            }
            return;
        }
        if (this.mode === 'friendly') {
            if (ch === '\x01') {
                this.mode = 'raw';
                this.code = '';
                this.emit('\r\nraw REPL; CTRL-B to exit\r\n>');
            } else if (ch === '\x04') {
                this.emit('MPY: soft reboot\r\n');
                this.runMain();
            }
            return;
        }
        if (ch === '\x02') {
            this.mode = 'friendly';
            this.emit('\r\nMicroPython v1.24.1 on 2024-11-29; ESP32S3\r\nType "help()" for more information.\r\n>>> ');
        } else if (ch === '\x01' || ch === '\x03') {
            this.code = '';
        } else if (ch === '\x04') {
            this.emit('OK');
            const {out, err} = this.exec(this.code);
            this.code = '';
            this.emit(`${out}\x04${err}\x04>`);
        } else {
            this.code += ch;
        }
    }

    exec (code) {
        this.ran.push(code);
        if (code.indexOf("'TB_INFO '") >= 0) {
            const stamp = this.files[STAMP_PATH];
            const tinkerbit = this.fw === 'tinkerbit';
            const info = {
                lang: 'micropython',
                mpy: '1.24.1',
                machine: this.machine,
                lib: typeof stamp === 'string' ? stamp : 'none',
                fw: this.fw,
                api: tinkerbit ? this.api : 0,
                ver: tinkerbit ? '0.1.0' : ''
            };
            return {out: `TB_INFO ${JSON.stringify(info)}\r\n`, err: ''};
        }
        const removeList = /^for p in (\[.*\]):/m.exec(code);
        if (removeList) {
            const removed = JSON.parse(removeList[1]).filter(p => p in this.files);
            removed.forEach(p => {
                delete this.files[p];
                delete this.raw[p];
            });
            return {out: removed.map(p => `TB_RM ${p}\r\n`).join(''), err: ''};
        }
        (code.match(/^_tb_rm\('([^']+)'\)$/gm) || []).forEach(call => {
            const target = /'([^']+)'/.exec(call)[1];
            Object.keys(this.files).filter(k => k === target || k.indexOf(`${target}/`) === 0)
                .forEach(k => delete this.files[k]);
        });
        let open = null;
        code.split('\n').forEach(line => {
            let m = /^_tb_f=open\("([^"]+)",?'wb'\)/.exec(line);
            if (m) {
                open = m[1];
                this.files[open] = '';
                this.raw[open] = Buffer.alloc(0);
            }
            m = /^_tb_f\.write\(_tb_d\('([^']*)'\)\)/.exec(line);
            if (m) {
                const last = Object.keys(this.files).filter(k => k.endsWith('.tmp'))
                    .pop();
                const target = open || last;
                const chunk = Buffer.from(m[1], 'base64');
                this.files[target] += chunk.toString('utf8');
                this.raw[target] = Buffer.concat([this.raw[target] || Buffer.alloc(0), chunk]);
            }
            m = /^os\.rename\("([^"]+)","([^"]+)"\)/.exec(line);
            if (m) {
                this.files[m[2]] = this.files[m[1]];
                this.raw[m[2]] = this.raw[m[1]];
                delete this.files[m[1]];
                delete this.raw[m[1]];
            }
        });
        return {out: '', err: ''};
    }

    runMain () {
        this.mode = 'running';
        const main = this.files['/main.py'] || '';
        if (main.indexOf('cloud.begin()') >= 0) {
            this.emit('Cloud: joining WiFi "SchoolNet"\r\n');
        }
        if (main.indexOf('raise') >= 0) {
            this.emit('Traceback (most recent call last):\r\n  File "main.py", line 3, in <module>\r\n' +
                'TinkerBitError: D1 is already used by Servo\r\nMicroPython v1.24.1\r\n>>> ');
            this.mode = 'friendly';
        }
    }
}

const library = {
    files: [
        {path: '/lib/tinkerbit/__init__.py', text: `# library\n${'x = 1\n'.repeat(900)}`},
        {path: '/boot.py', text: 'import tinkerbit\n'}
    ],
    stamp: 'studio-test1',
    firmwareFiles: [{path: '/boot.py', text: 'import tinkerbit\n'}],
    firmwareStamp: 'fw-test1'
};

const stockInfo = (board, lib) => ({
    lang: 'micropython',
    mpy: '1.24.1',
    machine: board.machine,
    lib,
    fw: 'stock',
    api: 0,
    ver: ''
});
const firmwareInfo = (board, lib) => ({
    lang: 'micropython',
    mpy: '1.24.1',
    machine: board.machine,
    lib,
    fw: 'tinkerbit',
    api: FIRMWARE_API,
    ver: '0.1.0'
});

// Test values only: the shapes Studio checks, never a real network or device key.
const CLOUD_CONFIG = {
    wifi_ssid: 'SchoolNet',
    wifi_password: 'test-wifi-pass',
    host: 'cloud.example.test',
    port: 8883,
    ws_path: '/mqtt',
    device_id: 'd_abcdefghij',
    token: `tbd_${'T'.repeat(43)}`,
    interval_sec: 10,
    min_interval_sec: 5
};

const failure = promise => promise.then(() => null, err => err);

const upload = (board, extra) => uploadMicroPython(Object.assign({
    port: board,
    source: 'import tinkerbit\nwhile True:\n    pass\n',
    library
}, extra));

describe('MicroPython upload over the raw REPL', () => {
    test('a new board gets the library, the stamp and main.py, then runs it', async () => {
        const board = new FakeBoard();
        const steps = [];
        const result = await upload(board, {onProgress: text => steps.push(text)});
        expect(result.libraryInstalled).toBe(true);
        expect(result.programError).toBe('');
        expect(result.info).toEqual(stockInfo(board, 'none'));
        expect(board.files['/lib/tinkerbit/__init__.py']).toBe(library.files[0].text);
        expect(board.files['/boot.py']).toBe('import tinkerbit\n');
        expect(board.files[STAMP_PATH]).toBe('studio-test1');
        expect(board.files['/main.py']).toContain('while True:');
        expect(Object.keys(board.files).filter(k => k.endsWith('.tmp'))).toEqual([]);
        expect(board.mode).toBe('running');
        expect(steps[steps.length - 1]).toMatch(/Starting/);
        expect(board.ran.some(code => code.indexOf('stop_all()') >= 0)).toBe(true);
        expect(board.cancelled).toBe(true);
    });

    test('a big file goes over in several small commands', async () => {
        const board = new FakeBoard();
        await upload(board);
        const libWrites = board.ran.filter(code => code.indexOf('_tb_f.write') >= 0);
        expect(libWrites.length).toBeGreaterThan(3);
        libWrites.forEach(code => expect(code.length).toBeLessThan(4096));
    });

    test('the next upload only sends main.py', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-test1'}});
        const result = await upload(board, {source: 'print(2)\n'});
        expect(result.libraryInstalled).toBe(false);
        expect(board.files['/boot.py']).toBeUndefined();
        expect(board.files['/main.py']).toBe('print(2)\n');
    });

    test('an old library is replaced', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-old'}});
        const result = await upload(board);
        expect(result.libraryInstalled).toBe(true);
        expect(board.files[STAMP_PATH]).toBe('studio-test1');
    });

    test('a program that stops at once reports its error line', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-test1'}});
        const result = await upload(board, {source: 'raise TinkerBitError("x")\n'});
        expect(result.programError).toBe('TinkerBitError: D1 is already used by Servo');
    });

    test('a board that ignores Ctrl-C is reset into safe mode', async () => {
        const board = new FakeBoard({deaf: true, files: {[STAMP_PATH]: 'studio-test1'}});
        const logs = [];
        const result = await upload(board, {onLog: text => logs.push(text)});
        expect(result.programError).toBe('');
        expect(logs.join('')).toMatch(/safe mode/);
        expect(board.files['/main.py']).toContain('while True:');
    }, 15000);

    test('also where RTS reaches the board by itself (macOS, Linux)', async () => {
        const board = new FakeBoard({deaf: true, rtsAtOnce: true, files: {[STAMP_PATH]: 'studio-test1'}});
        await upload(board);
        expect(board.files['/main.py']).toContain('while True:');
    }, 15000);

    test('a board that started with BOOT held keeps its program: RESET first, and a warning before it is got ready', async () => {
        const board = new FakeBoard({deaf: true, waiting: true, files: {'/main.py': 'print(1)\n'}});
        const err = await failure(upload(board));
        expect(err).toBeInstanceOf(NoMicroPythonError);
        expect(err.info).toEqual({lang: 'unknown', waiting: true});
        const friendly = friendlyUpload({phase: 'error', message: err.message, connected: true, supported: true});
        expect(friendly.text).toMatch(/Press RESET on the board once, without holding BOOT, then try again/);
        expect(friendly.tip).toMatch(/new board\?.*erases what is on the board/);
        expect(board.files['/main.py']).toBe('print(1)\n');
        expect(flashEspImagesOnPort).not.toHaveBeenCalled();
    }, 15000);

    test('a board running Arduino is reported as arduino from its boot text', async () => {
        const board = new FakeBoard({micropython: false});
        const err = await failure(upload(board));
        expect(err).toBeInstanceOf(NoMicroPythonError);
        expect(err.info).toEqual({lang: 'arduino'});
        expect(board.cancelled).toBe(true);
    }, 15000);

    test('a board that prints nothing is reported as unknown', async () => {
        const err = await failure(upload(new FakeBoard({micropython: false, rom: false})));
        expect(err).toBeInstanceOf(NoMicroPythonError);
        expect(err.info).toEqual({lang: 'unknown'});
    }, 15000);

    test('Cancel stops the upload', async () => {
        const board = new FakeBoard();
        const err = await failure(upload(board, {isAborted: () => true}));
        expect(err.message).toMatch(/cancelled/);
    });
});

describe('TinkerBit firmware and Cloud settings', () => {
    const cloudSource = 'from tinkerbit import cloud\ncloud.begin()\nwhile True:\n    pass\n';

    test('a TinkerBit firmware board gets boot.py instead of a library copy, once', async () => {
        const board = new FakeBoard({
            fw: 'tinkerbit',
            files: {
                [STAMP_PATH]: 'studio-test1',
                '/lib/tinkerbit/__init__.py': 'old',
                '/lib/tinkerbit/board.py': 'old pins',
                '/lib/ssd1306.py': 'old'
            }
        });
        const logs = [];
        const first = await upload(board, {onLog: text => logs.push(text)});
        expect(first.libraryInstalled).toBe(true);
        expect(first.info).toEqual(firmwareInfo(board, 'studio-test1'));
        expect(Object.keys(board.files).filter(k => k.indexOf('/lib/') === 0)).toEqual([]);
        expect(board.files['/boot.py']).toBe('import tinkerbit\n');
        expect(board.files[STAMP_PATH]).toBe('fw-test1');
        expect(logs.join('')).toContain(`Board: TinkerBit firmware (library 0.1.0, API ${FIRMWARE_API})`);

        const second = await upload(board, {source: 'print(2)\n'});
        expect(second.libraryInstalled).toBe(false);
        expect(board.files['/main.py']).toBe('print(2)\n');
    });

    test('a program that asks the AI gets /ai_model.bin byte for byte; others lose it', async () => {
        const model = Uint8Array.from([84, 66, 65, 73, 1, 3, 0, 0, 255, 128, 7, 0, 0, 0, 200, 66, 0, 10]);
        const board = new FakeBoard({fw: 'tinkerbit', files: {[STAMP_PATH]: 'fw-test1'}});
        const logs = [];
        await upload(board, {aiModel: model, onLog: text => logs.push(text)});
        expect(Array.from(board.raw['/ai_model.bin'])).toEqual(Array.from(model));
        expect(logs.join('')).toMatch(/Wrote what the AI learned to \/ai_model\.bin \(18 bytes\)/);

        const later = [];
        await upload(board, {onLog: text => later.push(text)});
        expect(board.files['/ai_model.bin']).toBeUndefined();
        expect(later.join('')).toMatch(/Removed the Edge AI examples of an earlier project/);
    });

    test('a Cloud upload writes /config.json and never logs the secrets', async () => {
        const board = new FakeBoard({fw: 'tinkerbit', files: {[STAMP_PATH]: 'fw-test1'}});
        const logs = [];
        const steps = [];
        const result = await upload(board, {
            source: cloudSource,
            config: CLOUD_CONFIG,
            onLog: text => logs.push(text),
            onProgress: text => steps.push(text)
        });
        expect(result.programError).toBe('');
        const written = JSON.parse(board.files[CONFIG_PATH]);
        const [year, month, day, hour, minute, second] = written.utc;
        expect(Math.abs(Date.now() - Date.UTC(year, month - 1, day, hour, minute, second))).toBeLessThan(60000);
        delete written.utc;
        expect(written).toEqual(CLOUD_CONFIG);
        expect(board.files['/main.py']).not.toContain(CLOUD_CONFIG.wifi_password);
        expect(board.files['/main.py']).not.toContain(CLOUD_CONFIG.token);
        const shown = logs.concat(steps).join('');
        expect(shown).toMatch(/Wrote the Cloud settings/);
        expect(shown).not.toContain(CLOUD_CONFIG.wifi_password);
        expect(shown).not.toContain(CLOUD_CONFIG.token);
        expect(result.output).toContain('Cloud: joining WiFi "SchoolNet"');
    });

    test('Cloud on stock MicroPython points to Update board and writes nothing', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-test1', '/main.py': 'print(1)\n'}});
        const err = await failure(upload(board, {source: cloudSource, config: CLOUD_CONFIG}));
        expect(err).toBeInstanceOf(NoMicroPythonError);
        expect(err.message).toMatch(/Cloud needs the TinkerBit firmware.*Update board/);
        expect(board.files[CONFIG_PATH]).toBeUndefined();
        expect(board.files['/main.py']).toBe('print(1)\n');
        const friendly = friendlyUpload({phase: 'error', message: err.message, connected: true, supported: true});
        expect([friendly.text, friendly.ready]).toEqual(['Your board needs an update first.', true]);
    });

    test('a project without Cloud removes an earlier project\'s Cloud settings', async () => {
        const board = new FakeBoard({
            fw: 'tinkerbit',
            files: {
                [STAMP_PATH]: 'fw-test1',
                [CONFIG_PATH]: JSON.stringify(CLOUD_CONFIG)
            }
        });
        const logs = [];
        await upload(board, {onLog: text => logs.push(text)});
        expect(board.files[CONFIG_PATH]).toBeUndefined();
        expect(logs.join('')).toMatch(/Removed the Cloud settings/);
    });

    test('a firmware with another library API is not uploaded to', async () => {
        const older = new FakeBoard({fw: 'tinkerbit', api: FIRMWARE_API - 1, files: {[STAMP_PATH]: 'fw-test1'}});
        const errOld = await failure(upload(older));
        expect(errOld.message).toMatch(/older TinkerBit firmware.*Update board/);
        expect(older.files['/main.py']).toBeUndefined();

        const newer = new FakeBoard({fw: 'tinkerbit', api: FIRMWARE_API + 1, files: {[STAMP_PATH]: 'fw-test1'}});
        const errNew = await failure(upload(newer));
        expect(errNew.message).toMatch(/newer TinkerBit firmware.*Reload the page/);
        expect(newer.files['/main.py']).toBeUndefined();
    });

    test('the Studio expects the API of the library it bundles', () => {
        const initPath = path.join(__dirname, '../../../firmware/micropython/lib/tinkerbit/__init__.py');
        expect(Number(/^API = (\d+)$/m.exec(fs.readFileSync(initPath, 'utf8'))[1])).toBe(FIRMWARE_API);
    });

    test('the firmware file is the one the Studio checks for', () => {
        const {url, sha256} = studioBoard.firmware;
        const bin = fs.readFileSync(path.join(__dirname, '../../..', url));
        expect(createHash('sha256')
            .update(bin)
            .digest('hex')).toBe(sha256);
        expect(firmwareImages(new Uint8Array(bin)).map(i => i.address)).toEqual([0, 0xe000, 0x10000]);
    });
});

describe('Update board installs MicroPython; Upload never does', () => {
    const readBin = url => fs.readFileSync(path.join(__dirname, '../../..', url));
    const serve = bytesOf => {
        global.fetch = jest.fn(url => {
            const bytes = bytesOf(url);
            return Promise.resolve({
                ok: true,
                status: 200,
                arrayBuffer: () =>
                    Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
            });
        });
    };
    let written;
    const updateBoard = async (port, logs = []) => {
        await installFirmware(port, null, text => logs.push(text));
        return installLibrary({port, library, onLog: text => logs.push(text)});
    };
    // The older board Studio was for, and a chip it never knew.
    const OTHERS = [
        {chipName: 'ESP32', machine: 'Generic ESP32 module with ESP32'},
        {chipName: 'ESP32-C3', machine: 'ESP32C3 module with ESP32C3'}
    ];

    beforeEach(() => {
        forgetBundledFirmware();
        written = null;
        flashEspImagesOnPort.mockReset();
        // The flasher asks for the images once it knows the chip.
        flashEspImagesOnPort.mockImplementation(async (port, firmware) => {
            written = (await firmware.forChip(port.chipName)).images;
            port.installMicroPython();
        });
        serve(readBin);
    });

    afterEach(() => {
        delete global.fetch;
    });

    test('a MicroPython board with the library only gets main.py', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-test1'}});
        const logs = [];
        const result = await upload(board, {onLog: text => logs.push(text)});
        expect(result.libraryInstalled).toBe(false);
        expect(flashEspImagesOnPort).not.toHaveBeenCalled();
        expect(global.fetch).not.toHaveBeenCalled();
        expect(logs.join(''))
            .toMatch(/Board: MicroPython 1\.24\.1 on TinkerBit ESP32-S3 with ESP32S3, library studio-test1/);
    });

    test('Upload on an Arduino board points to Update board and flashes nothing', async () => {
        const board = new FakeBoard({micropython: false});
        const err = await failure(upload(board));
        expect(err).toBeInstanceOf(NoMicroPythonError);
        expect(err.message).toMatch(/Update board/);
        expect(flashEspImagesOnPort).not.toHaveBeenCalled();
        expect(global.fetch).not.toHaveBeenCalled();
        const friendly = friendlyUpload({phase: 'error', message: err.message, connected: true, supported: true});
        expect(friendly.text).toBe('Your board is new to Studio. Get it ready first.');
        expect(friendly.ready).toBe(true);
    }, 15000);

    test('checking a MicroPython board reports it and starts its program again', async () => {
        const board = new FakeBoard({files: {[STAMP_PATH]: 'studio-test1', '/main.py': 'print(1)\n'}});
        const info = await checkBoard({port: board});
        expect(info).toEqual(stockInfo(board, 'studio-test1'));
        expect(board.mode).toBe('running');
        expect(board.files['/main.py']).toBe('print(1)\n');
    });

    test('checking an Arduino or silent board reports it without changing anything', async () => {
        expect(await checkBoard({port: new FakeBoard({micropython: false})})).toEqual({lang: 'arduino'});
        expect(await checkBoard({port: new FakeBoard({micropython: false, rom: false})})).toEqual({lang: 'unknown'});
        expect(flashEspImagesOnPort).not.toHaveBeenCalled();
    }, 20000);

    test('Update board flashes the TinkerBit firmware, then boot.py, and no program', async () => {
        const board = new FakeBoard({micropython: false});
        const info = await updateBoard(board);
        expect(flashEspImagesOnPort).toHaveBeenCalledTimes(1);
        expect(global.fetch.mock.calls).toEqual([[studioBoard.firmware.url]]);
        expect(written.map(i => i.address)).toEqual([0, 0xe000, 0x10000]);
        expect(info).toEqual(firmwareInfo(board, 'fw-test1'));
        expect(board.files[STAMP_PATH]).toBe('fw-test1');
        expect(board.files['/boot.py']).toBe('import tinkerbit\n');
        expect(board.files['/lib/tinkerbit/__init__.py']).toBeUndefined();
        expect(board.files['/main.py']).toBeUndefined();
    }, 20000);

    test('Update board on a MicroPython board removes the old program, Cloud settings and library copy', async () => {
        const board = new FakeBoard({files: {
            [STAMP_PATH]: 'studio-test1',
            '/main.py': 'print(1)\n',
            [CONFIG_PATH]: JSON.stringify(CLOUD_CONFIG),
            '/lib/tinkerbit/__init__.py': 'old',
            '/lib/tinkerbit/board.py': 'old pins',
            '/lib/ssd1306.py': 'old'
        }});
        const logs = [];
        await updateBoard(board, logs);
        expect(Object.keys(board.files).sort()).toEqual(['/boot.py', STAMP_PATH]);
        expect(logs.join('')).toMatch(/Removed the old program/);
        expect(logs.join('')).not.toContain(CLOUD_CONFIG.wifi_password);
    }, 20000);

    test('a board that started with BOOT held gets the firmware and runs again', async () => {
        const board = new FakeBoard({deaf: true, waiting: true});
        expect(await checkBoard({port: board})).toEqual({lang: 'unknown', waiting: true});
        const logs = [];
        const info = await updateBoard(board, logs);
        expect(written.map(i => i.address)).toEqual([0, 0xe000, 0x10000]);
        expect(logs.join('')).toContain('Installing TinkerBit firmware (MicroPython 1.24.1)');
        expect(info).toEqual(firmwareInfo(board, 'fw-test1'));
        expect(await checkBoard({port: board})).toEqual(firmwareInfo(board, 'fw-test1'));
    }, 20000);

    OTHERS.forEach(({chipName, machine}) =>
        test(`another board (${chipName}) is refused everywhere, and nothing is written to it`, async () => {
            const board = new FakeBoard({chipName, machine, files: {'/main.py': 'print(1)\n'}});
            const logs = [];
            const onLog = text => logs.push(text);
            const refusals = [
                await failure(updateBoard(board, logs)),
                await failure(checkBoard({port: board, onLog})),
                await failure(upload(board, {onLog}))
            ];
            expect(refusals.map(err => err && err.message)).toEqual([WRONG_BOARD, WRONG_BOARD, WRONG_BOARD]);
            expect(written).toBeNull();
            expect(board.files).toEqual({'/main.py': 'print(1)\n'});
            // "Details" says what the board really is.
            expect(logs.join('')).toContain(`The chip on this board is ${chipName}\r\n`);
            expect(logs.join('')).toContain(`This board says it is "${machine}"\r\n`);
        }));

    test('the refusal says which board to plug in', () => {
        expect(friendlyUpload({phase: 'error', message: WRONG_BOARD, connected: true, supported: true})).toEqual({
            tone: 'error',
            text: 'This is another board. Studio works only with the TinkerBit ESP32-S3.',
            tip: 'Plug in your TinkerBit board, then try again.',
            ready: false
        });
    });

    test('a damaged or missing firmware download leaves the board alone', async () => {
        serve(url => {
            const bytes = readBin(url);
            bytes[0x20000] ^= 0xff;
            return bytes;
        });
        const damaged = await failure(updateBoard(new FakeBoard({micropython: false})));
        expect(damaged.message).toMatch(/damaged/);
        global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
        const offline = await failure(updateBoard(new FakeBoard({micropython: false})));
        expect(offline.message).toMatch(/Check your internet/);
        expect(flashEspImagesOnPort).not.toHaveBeenCalled();
    }, 20000);

    test('MicroPython that does not start after flashing says so', async () => {
        flashEspImagesOnPort.mockImplementation((port, firmware) => firmware.forChip(port.chipName));
        const err = await failure(updateBoard(new FakeBoard({micropython: false})));
        expect(err.message).toMatch(/did not start after installing/);
    }, 40000);
});

describe('MicroPython firmware file', () => {
    const fakeBin = (chipId = 9) => {
        const bin = new Uint8Array(0x20000).fill(0xff);
        // The bootloader at the start and the app at 0x10000 both name their chip.
        [0, 0x10000].forEach(at => {
            bin[at] = 0xe9;
            bin[at + 12] = chipId;
            bin[at + 13] = 0;
        });
        bin[0x8000] = 0xaa;
        bin[0x8001] = 0x50;
        return bin;
    };
    const bytesOf = image => Buffer.from(image.data, 'base64');

    test('is split at 0xe000 and 0x10000 with every byte kept', () => {
        const bin = fakeBin();
        const images = firmwareImages(bin);
        expect(images.map(i => i.address)).toEqual([0, 0xe000, 0x10000]);
        const joined = Buffer.concat(images.map(bytesOf));
        expect(joined.equals(Buffer.from(bin))).toBe(true);
        expect(bytesOf(images[2])[0]).toBe(0xe9);
    });

    test('anything else is refused with a reason', () => {
        expect(() => firmwareImages(new Uint8Array(100))).toThrow('not a MicroPython firmware file for the ESP32-S3');
        const noTable = fakeBin();
        noTable[0x8000] = 0xff;
        expect(() => firmwareImages(noTable)).toThrow(/partition table/);
        // The older board's file, and one with an app for another chip.
        expect(() => firmwareImages(fakeBin(0))).toThrow('for a different chip, not the ESP32-S3');
        const mixed = fakeBin();
        mixed[0x1000c] = 5;
        expect(() => firmwareImages(mixed)).toThrow('for a different chip, not the ESP32-S3');
    });
});

describe('raw REPL link', () => {
    test('a Python error comes back as its last line', async () => {
        const board = new FakeBoard();
        board.exec = () => ({
            out: '',
            err: 'Traceback (most recent call last):\r\nNameError: name \'x\' isn\'t defined\r\n'
        });
        const link = new ReplLink(board);
        await link.start();
        await link.enterRaw();
        const err = await failure(link.run('x'));
        expect(err.message).toBe("NameError: name 'x' isn't defined");
        expect(err.traceback).toMatch(/^Traceback/);
        await link.stop();
    });

    test('MicroPython steps and errors read plainly, without the BOOT button advice', () => {
        const at = (phase, message) => friendlyUpload({phase, message, connected: true, supported: true});
        expect(at('uploading', 'Installing the TinkerBit library (1/5)…').text).toMatch(/first time only/);
        expect(at('uploading', 'MicroPython: Writing image 2/3…').text)
            .toMatch(/Putting the TinkerBit firmware on your board/);
        expect(at('uploading', 'Checking your board…').text).toBe('Checking your board…');
        expect(at('error', 'The downloaded TinkerBit firmware is damaged. Reload the page.').text)
            .toMatch(/damaged/);
        expect(at('uploading', 'Sending your program…').text).toBe('Sending to your board…');
        const crash = at('error', 'Your program stopped: TinkerBitError: D1 is already used by Servo');
        expect(crash.text).toMatch(/D1 is already used/);
        expect(crash.tip).not.toMatch(/BOOT/);
        expect(at('error', 'The board stopped answering. Check the USB cable, then Upload again.').text)
            .not.toMatch(/BOOT/);
        expect(at('error', 'This MicroPython firmware is for a different chip, not the ESP32-S3.').text)
            .toMatch(/different chip/);
    });

    test('lastLine skips blank lines', () => {
        expect(lastLine('a\r\nb\r\n\r\n')).toBe('b');
        expect(lastLine('')).toBe('');
    });

    test('opening drops RTS before DTR so the board is not reset', async () => {
        const board = new FakeBoard();
        const seen = [];
        const original = board.setSignals.bind(board);
        board.setSignals = s => {
            seen.push(Object.keys(s).join());
            return original(s);
        };
        const link = new ReplLink(board);
        await link.start();
        await link.stop();
        expect(seen).toEqual(['requestToSend', 'dataTerminalReady']);
    });
});
