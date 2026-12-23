import React from 'react';
import ReactDOM from 'react-dom';
import {Simulate, act} from 'react-dom/test-utils';
import {TextDecoder as NodeTextDecoder, TextEncoder as NodeTextEncoder} from 'util';

import SerialMonitorPanel from '../../../src/beginner-studio/components/code/SerialMonitorPanel.jsx';
import useSerialMonitor from '../../../src/beginner-studio/hooks/useSerialMonitor';

let mockHandler = null;
let mockMonitoring = false;
const mockSignals = [];
const mockPort = {
    setSignals: jest.fn(s => {
        mockSignals.push(s);
        return Promise.resolve();
    })
};
let mockUploading = false;

jest.mock('../../../src/lib/web-serial/serial-monitor', () => ({
    FLASH_START: 'flash-start',
    FLASH_COMPLETE: 'flash-complete',
    MONITOR_START: 'monitor-start',
    MONITOR_STOP: 'monitor-stop',
    webSerialMonitorEvents: {addEventListener: jest.fn(), removeEventListener: jest.fn()},
    setSerialDataHandler: jest.fn(fn => {
        mockHandler = fn;
    }),
    isSerialMonitoring: jest.fn(() => mockMonitoring),
    startSerialMonitor: jest.fn(() => {
        mockMonitoring = true;
        return Promise.resolve();
    }),
    stopSerialMonitor: jest.fn(() => {
        mockMonitoring = false;
        return Promise.resolve();
    }),
    writeSerialMonitor: jest.fn(() => Promise.resolve())
}));
jest.mock('../../../src/lib/web-serial/web-serial-port', () => ({
    isConnected: () => true,
    getPort: () => mockPort
}));
jest.mock('../../../src/lib/web-serial/upload-state', () => ({isUploadInProgress: () => mockUploading}));
jest.mock('../../../src/lib/web-serial/supported-browsers', () => ({isWebSerialSupported: () => true}));
jest.mock('../../../src/beginner-studio/context/StudioContext.jsx', () => ({
    useStudio: () => ({K: {}, connections: []})
}));

if (typeof global.TextDecoder === 'undefined') {
    global.TextDecoder = NodeTextDecoder;
}
const encoder = new NodeTextEncoder();

let root;
let result;
let now;
let draws;

const Harness = () => {
    result = useSerialMonitor({connected: true});
    draws++;
    return null;
};

const flush = () => act(async () => {
    for (let i = 0; i < 10; i++) {
        await Promise.resolve();
    }
});

// Move the clock and the timers together, letting awaited timeouts resume.
const tick = async ms => {
    now += ms;
    act(() => {
        jest.runTimersToTime(ms);
    });
    await flush();
};

const boardSays = text => act(() => {
    mockHandler(encoder.encode(text));
});

// Start, then let the reset finish (it holds EN low for 100 ms).
const startMonitor = async () => {
    let started;
    act(() => {
        started = result.start();
    });
    await flush();
    await tick(100);
    await act(() => started);
};

beforeEach(async () => {
    jest.useFakeTimers();
    now = 1000000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    mockSignals.length = 0;
    mockPort.setSignals.mockClear();
    mockMonitoring = false;
    mockUploading = false;
    root = document.createElement('div');
    act(() => {
        ReactDOM.render(<Harness />, root);
    });
    await flush();
});

afterEach(() => {
    act(() => {
        ReactDOM.unmountComponentAtNode(root);
    });
    Date.now.mockRestore();
    jest.useRealTimers();
});

describe('Serial monitor Start restarts the board', () => {
    test('it holds EN low with GPIO 0 high, then lets go, so a board in flashing mode runs its program', async () => {
        await startMonitor();
        expect(result.monitoring).toBe(true);
        // One signal per call and DTR last: on Windows an ESP32-S3 hears RTS only with the next DTR.
        expect(mockSignals).toEqual([
            {requestToSend: true},
            {dataTerminalReady: false},
            {requestToSend: false},
            {dataTerminalReady: false}
        ]);
    });

    test('the boot log right after the reset is left out; the program lines show', async () => {
        await startMonitor();
        boardSays('ESP-ROM:esp32s3-20210327\r\nrst:0x15 (USB_UART_CHIP_RESET)');
        expect(result.lines).toBe('');
        await tick(500);
        boardSays('TinkerBit Beginner ready\r\n');
        expect(result.lines).toBe('TinkerBit Beginner ready\r\n');
    });

    // Button Lamp on an ESP32-S3 prints thousands of lines a second: drawing each froze the page.
    test('a program that prints without a pause is drawn ten times a second, up to its last line', async () => {
        await startMonitor();
        await tick(1000);
        boardSays('Push Button: open\n');
        expect(result.lines).toBe('Push Button: open\n');
        draws = 0;
        for (let i = 0; i < 500; i++) {
            boardSays(`line ${i}\n`);
        }
        expect(result.lines).toBe('Push Button: open\n');
        await tick(100);
        expect(draws).toBeLessThan(4);
        expect(result.lines).toMatch(/line 499\n$/);
        // Clear empties the panel at once, also while more is waiting to be drawn.
        boardSays('left over\n');
        act(() => result.clear());
        expect(result.lines).toBe('');
        await tick(100);
        expect(result.lines).toBe('');
        boardSays('next\n');
        expect(result.lines).toBe('next\n');
    });

    test('a silent board gets the press-RESET hint, which goes away when it prints', async () => {
        await startMonitor();
        await tick(3900);
        expect(result.hint).toBe('');
        await tick(200);
        expect(result.hint).toMatch(/press RESET on the board once/);
        boardSays('hello\r\n');
        expect(result.hint).toBe('');
    });

    test('a board that prints in time never sees the hint', async () => {
        await startMonitor();
        await tick(1500);
        boardSays('TinkerBit Beginner ready\r\n');
        await tick(5000);
        expect(result.hint).toBe('');
    });

    test('Stop clears the hint and its timer', async () => {
        await startMonitor();
        await act(() => result.stop());
        await tick(5000);
        expect(result.hint).toBe('');
        expect(result.monitoring).toBe(false);
    });

    test('a driver that refuses the signals still starts the monitor and shows output at once', async () => {
        mockPort.setSignals.mockImplementationOnce(() => Promise.reject(new Error('not supported')));
        await startMonitor();
        expect(result.monitoring).toBe(true);
        boardSays('LED: blink 400ms\r\n');
        expect(result.lines).toBe('LED: blink 400ms\r\n');
    });

    test('Start during an upload does nothing to the board', async () => {
        mockUploading = true;
        await startMonitor();
        expect(result.monitoring).toBe(false);
        expect(result.error).toMatch(/Wait for the upload to finish/);
        expect(mockSignals).toEqual([]);
    });

    test('a double click restarts the board once', async () => {
        let first;
        let second;
        act(() => {
            first = result.start();
            second = result.start();
        });
        await flush();
        await tick(100);
        await act(() => Promise.all([first, second]));
        expect(mockSignals.filter(s => s.requestToSend === true)).toHaveLength(1);
    });
});

test('the panel shows the press-RESET hint when the board stays silent', async () => {
    act(() => {
        ReactDOM.render(<SerialMonitorPanel connected />, root);
    });
    await flush();
    act(() => Simulate.click([...root.querySelectorAll('button')].find(b => b.textContent === 'Start')));
    await flush();
    await tick(100);
    expect(root.textContent).toMatch(/Listening/);
    expect(root.textContent).not.toMatch(/press RESET/);
    await tick(4200);
    expect(root.textContent).toMatch(/press RESET on the board once/);
});
