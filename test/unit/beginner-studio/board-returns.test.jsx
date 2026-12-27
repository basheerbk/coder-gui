import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';
import {TextDecoder as NodeTextDecoder, TextEncoder as NodeTextEncoder} from 'util';

jest.mock('../../../src/lib/web-serial/supported-browsers', () => ({isWebSerialSupported: () => true}));

const mockUploadMicroPython = jest.fn();
jest.mock('../../../src/beginner-studio/micropython/upload', () => ({
    uploadMicroPython: options => mockUploadMicroPython(options)
}));
jest.mock('../../../src/beginner-studio/micropython/libraryFiles', () => ({default: {}, __esModule: true}));

if (typeof global.TextDecoder === 'undefined') {
    global.TextDecoder = NodeTextDecoder;
    global.TextEncoder = NodeTextEncoder;
}

// This jsdom has an EventTarget that nobody may construct.
global.EventTarget = class {
    constructor () {
        this.handlers = {};
    }
    addEventListener (type, fn) {
        this.handlers[type] = (this.handlers[type] || []).concat([fn]);
    }
    removeEventListener (type, fn) {
        this.handlers[type] = (this.handlers[type] || []).filter(other => other !== fn);
    }
    dispatchEvent (event) {
        (this.handlers[event.type] || []).forEach(fn => fn(event));
    }
};

const {default: useBoardUpload} = require('../../../src/beginner-studio/hooks/useBoardUpload');
const {WRONG_BOARD} = require('../../../src/beginner-studio/micropython/boardInfo');
const {
    getPort,
    isConnected,
    closePort,
    onPortChange,
    openKnownPort,
    requestAndOpenPort,
    waitForPort,
    waitForRestart
} = require('../../../src/lib/web-serial/web-serial-port');
const {
    MONITOR_STOP,
    isSerialMonitoring,
    setSerialDataHandler,
    startSerialMonitor,
    stopSerialMonitor,
    webSerialMonitorEvents
} = require('../../../src/lib/web-serial/serial-monitor');

const S3 = {usbVendorId: 0x303A, usbProductId: 0x1001};
// Another board: most of them have a USB-serial chip.
const CH340 = {usbVendorId: 0x1A86, usbProductId: 0x7523};

/** A Web Serial port as Chrome has it: a board that left never opens on this object again. */
class FakePort {
    constructor (ids) {
        this.ids = ids;
        this.gone = false;
        this.opens = [];
        this.readable = null;
        this.writable = null;
        this.reading = null;
    }

    getInfo () {
        return this.ids;
    }

    open ({baudRate}) {
        if (this.gone) {
            return Promise.reject(new Error('Failed to open serial port.'));
        }
        this.opens.push(baudRate);
        this.readable = {getReader: () => ({
            read: () => new Promise((resolve, reject) => {
                this.reading = {resolve, reject};
            }),
            cancel: () => {
                if (this.reading) {
                    this.reading.resolve({done: true});
                }
                return Promise.resolve();
            },
            releaseLock: () => {}
        })};
        this.writable = {locked: false, getWriter: () => ({releaseLock: () => {}})};
        return Promise.resolve();
    }

    close () {
        this.readable = null;
        this.writable = null;
        return Promise.resolve();
    }

    says (text) {
        this.reading.resolve({value: new NodeTextEncoder().encode(text), done: false});
    }

    // A break or a framing error: the stream ends, and the port gives a new one.
    noise () {
        this.reading.reject(new Error('BreakError'));
    }
}

let serial;

// The board leaves USB: reading fails first, and the page hears about it a moment later.
const leave = port => {
    port.gone = true;
    port.readable = null;
    port.writable = null;
    if (port.reading) {
        port.reading.reject(new Error('The device has been lost.'));
    }
    serial.emit('disconnect', port);
};

const comeBack = ids => {
    const port = new FakePort(ids);
    serial.emit('connect', port);
    return port;
};

const flush = async () => {
    for (let i = 0; i < 20; i++) {
        await Promise.resolve();
    }
};

const tick = async ms => {
    for (let done = 0; done < ms; done += 50) {
        await flush();
        jest.runTimersToTime(50);
    }
    await flush();
};

const connect = async ids => {
    const port = new FakePort(ids);
    serial.requestPort.mockImplementationOnce(() => Promise.resolve(port));
    const opened = requestAndOpenPort(115200);
    await tick(200);
    await opened;
    return port;
};

let nowSpy;
beforeEach(() => {
    jest.useFakeTimers();
    let now = 1000000;
    nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => {
        now += 1;
        return now;
    });
    const handlers = (serial && serial.handlers) || {connect: [], disconnect: []};
    serial = {
        handlers,
        requestPort: jest.fn(() => Promise.reject(new Error('No port selected by the user.'))),
        addEventListener: (type, fn) => handlers[type].push(fn),
        emit: (type, port) => handlers[type].forEach(fn => fn({type, target: port}))
    };
    Object.defineProperty(navigator, 'serial', {value: serial, configurable: true});
});

afterEach(async () => {
    await stopSerialMonitor();
    await closePort();
    setSerialDataHandler(null);
    nowSpy.mockRestore();
    jest.useRealTimers();
});

describe('a board that leaves USB', () => {
    test('is no longer connected, and is taken back when it returns as a new port', async () => {
        const port = await connect(S3);
        expect(getPort()).toBe(port);
        const heard = [];
        const stop = onPortChange(() => heard.push(isConnected()));
        leave(port);
        expect(isConnected()).toBe(false);
        const back = comeBack(S3);
        expect(getPort()).toBe(back);
        expect(heard).toEqual([false, true]);
        stop();
        leave(back);
        expect(heard).toHaveLength(2);
    });

    test('another sort of board does not take its place, nor does any after the student disconnects', async () => {
        const port = await connect(S3);
        leave(port);
        comeBack(CH340);
        expect(isConnected()).toBe(false);
        await closePort();
        comeBack(S3);
        expect(isConnected()).toBe(false);
    });

    test('a second board coming or going changes nothing', async () => {
        const port = await connect(S3);
        const other = comeBack(S3);
        expect(getPort()).toBe(port);
        leave(other);
        expect(getPort()).toBe(port);
    });

    test('waitForPort waits for it, and gives up', async () => {
        const port = await connect(S3);
        expect(await waitForPort(1000)).toBe(port);
        leave(port);
        const waiting = waitForPort(1000);
        await tick(500);
        const back = comeBack(S3);
        expect(await waiting).toBe(back);
        leave(back);
        const never = waitForPort(1000);
        await tick(1100);
        expect(await never).toBeNull();
    });

    test('waitForRestart follows a chip with its own USB; a board with a USB-serial chip stays', async () => {
        const port = await connect(S3);
        const restarted = waitForRestart(port);
        await tick(100);
        leave(port);
        await tick(400);
        const back = comeBack(S3);
        expect(await restarted).toBe(back);
        // Already back before anyone asked.
        expect(await waitForRestart(port)).toBe(back);

        const maker = await connect(CH340);
        expect(await waitForRestart(maker)).toBe(maker);
    });
});

describe('a board this browser was allowed to use before', () => {
    const known = async (...ports) => {
        serial.getPorts = jest.fn(() => Promise.resolve(ports));
        const opened = openKnownPort(S3.usbVendorId, 115200);
        await tick(2000);
        return opened;
    };

    test('is opened without asking again, and followed like one that was chosen', async () => {
        const port = new FakePort(S3);
        expect(await known(new FakePort(CH340), port)).toBe(port);
        expect([getPort(), port.opens]).toEqual([port, [115200]]);
        expect(serial.requestPort).not.toHaveBeenCalled();
        leave(port);
        expect(isConnected()).toBe(false);
        expect(comeBack(S3)).toBe(getPort());
    });

    test('is chosen by the student when there are two, or when it does not open', async () => {
        expect(await known(new FakePort(S3), new FakePort(S3))).toBe(null);
        expect(await known(new FakePort(CH340))).toBe(null);
        const busy = new FakePort(S3);
        busy.gone = true;
        expect(await known(busy)).toBe(null);
        expect(isConnected()).toBe(false);
    });
});

describe('the serial monitor', () => {
    let text;
    let stops;
    const onStop = () => {
        stops += 1;
    };

    beforeEach(() => {
        text = '';
        stops = 0;
        setSerialDataHandler(bytes => {
            text += new NodeTextDecoder().decode(bytes);
        });
        webSerialMonitorEvents.addEventListener(MONITOR_STOP, onStop);
    });

    afterEach(() => webSerialMonitorEvents.removeEventListener(MONITOR_STOP, onStop));

    const start = async baud => {
        const started = startSerialMonitor(baud);
        await tick(250);
        await started;
        await flush();
    };

    test('goes on reading after RESET on a board with its own USB', async () => {
        const port = await connect(S3);
        await start(115200);
        port.says('one ');
        await flush();
        leave(port);
        await tick(400);
        const back = comeBack(S3);
        await tick(500);
        expect(back.opens).toEqual([115200]);
        back.says('two');
        await flush();
        expect(text).toBe('one two');
        expect(isSerialMonitoring()).toBe(true);
        expect(stops).toBe(0);
    });

    test('stops when the board stays away', async () => {
        const port = await connect(S3);
        await start(115200);
        leave(port);
        await tick(3500);
        expect(isSerialMonitoring()).toBe(false);
        expect(stops).toBe(1);
        // Coming back later connects the board, but does not start the monitor by itself.
        const back = comeBack(S3);
        await tick(500);
        expect(isConnected()).toBe(true);
        expect(back.opens).toEqual([]);
    });

    test('stopping it while the board is away ends the wait', async () => {
        const port = await connect(S3);
        await start(115200);
        leave(port);
        await tick(300);
        await stopSerialMonitor();
        const back = comeBack(S3);
        await tick(500);
        expect(back.opens).toEqual([]);
        expect(isSerialMonitoring()).toBe(false);
    });

    test('noise on the line does not end it', async () => {
        const port = await connect(CH340);
        await start(9600);
        port.noise();
        await flush();
        port.says('still here');
        await flush();
        expect(text).toBe('still here');
        expect(port.opens).toEqual([115200, 9600]);
    });
});

describe('the Upload button', () => {
    let root;
    let upload;
    const Probe = () => {
        upload = useBoardUpload();
        return null;
    };

    beforeEach(() => {
        root = document.createElement('div');
        act(() => {
            ReactDOM.render(<Probe />, root);
        });
    });

    afterEach(() => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
    });

    const connectInStudio = async ids => {
        const port = new FakePort(ids);
        serial.requestPort.mockImplementationOnce(() => Promise.resolve(port));
        await act(async () => {
            upload.connectBoard();
            await tick(400);
        });
        expect(upload.connected).toBe(true);
        return port;
    };

    const pass = ms => act(async () => {
        await tick(ms);
    });

    test('RESET does not disturb it; an unplugged board is gone, and connects itself when plugged in', async () => {
        const port = await connectInStudio(S3);
        const seen = [];
        act(() => leave(port));
        await pass(400);
        seen.push(upload.connected);
        let back;
        act(() => {
            back = comeBack(S3);
        });
        await pass(1600);
        seen.push(upload.connected);
        expect(seen).toEqual([true, true]);

        act(() => leave(back));
        await pass(1600);
        expect(upload.connected).toBe(false);
        act(() => {
            comeBack(S3);
        });
        await pass(100);
        expect(upload.connected).toBe(true);
        expect(serial.requestPort).toHaveBeenCalledTimes(1);
    });

    const pick = async ids => {
        const port = new FakePort(ids);
        serial.requestPort.mockImplementationOnce(() => Promise.resolve(port));
        await act(async () => {
            upload.connectBoard();
            await tick(400);
        });
        return port;
    };

    test('another board is refused as soon as it is picked, and its port is free again', async () => {
        const port = await pick(CH340);
        expect(upload.connected).toBe(false);
        expect([upload.phase, upload.message]).toEqual(['error', WRONG_BOARD]);
        expect(port.opens).toHaveLength(1);
        expect(port.readable).toBeNull();
        // It is not taken back by itself either.
        act(() => leave(port));
        act(() => {
            comeBack(CH340);
        });
        await pass(1600);
        expect(upload.connected).toBe(false);

        await connectInStudio(S3);
        expect(upload.phase).toBe('idle');
    });

    test('a port that does not say what it is is asked at the upload', async () => {
        const port = await pick({});
        expect(upload.connected).toBe(true);
        mockUploadMicroPython.mockImplementationOnce(() => Promise.reject(new Error(WRONG_BOARD)));
        await act(async () => {
            upload.uploadPython('import tinkerbit');
            await tick(600);
        });
        expect(mockUploadMicroPython.mock.calls[0][0]).toMatchObject({port, source: 'import tinkerbit'});
        expect([upload.phase, upload.message]).toEqual(['error', WRONG_BOARD]);
    });

    test('Upload goes to the board that came back after RESET', async () => {
        const port = await connectInStudio(S3);
        act(() => leave(port));
        mockUploadMicroPython.mockClear();
        mockUploadMicroPython.mockImplementationOnce(() => Promise.resolve({info: {}, output: ''}));
        let back;
        await act(async () => {
            upload.uploadPython('import tinkerbit');
            await tick(400);
            back = comeBack(S3);
            await tick(1000);
        });
        expect(mockUploadMicroPython.mock.calls[0][0].port).toBe(back);
        expect(upload.phase).toBe('success');
        // The student was not asked to pick a board again.
        expect(serial.requestPort).toHaveBeenCalledTimes(1);
    });
});
