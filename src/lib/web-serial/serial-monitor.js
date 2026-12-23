import {getPort, reopenPort, waitForPort} from './web-serial-port';

const FLASH_START = 'flash-start';
const FLASH_COMPLETE = 'flash-complete';
const MONITOR_START = 'monitor-start';
const MONITOR_STOP = 'monitor-stop';

const webSerialMonitorEvents = new EventTarget();

let monitorReader = null;
let monitorWriter = null;
let isMonitoring = false;
let currentBaudRate = 9600;
let dataHandler = null;
const listeners = new Set();
// Counts startSerialMonitor calls: a reader that waits for its board stops when a newer one starts.
let session = 0;

// The page hears that the board left a moment after reading fails.
const LEFT_MS = 200;
// RESET takes a board with its own USB (ESP32-S3) away for about half a second.
const COMES_BACK_MS = 3000;

const delay = ms => new Promise(r => setTimeout(r, ms));

const releaseWriter = () => {
    if (monitorWriter) {
        try {
            monitorWriter.releaseLock();
        } catch (e) {
            // ignore
        }
        monitorWriter = null;
    }
};

const releaseLocks = async () => {
    if (isMonitoring) {
        webSerialMonitorEvents.dispatchEvent(new Event(MONITOR_STOP));
    }
    isMonitoring = false;

    if (monitorReader) {
        try {
            await monitorReader.cancel();
        } catch (e) {
            // ignore
        }
        try {
            monitorReader.releaseLock();
        } catch (e) {
            // ignore
        }
        monitorReader = null;
    }

    releaseWriter();
};

// Read until the monitor stops (false) or the port fails (true).
const pump = async () => {
    const port = getPort();
    if (!port || !port.readable) {
        return false;
    }

    monitorReader = port.readable.getReader();
    if (port.writable && !port.writable.locked) {
        monitorWriter = port.writable.getWriter();
    }

    let failed = false;
    try {
        while (isMonitoring && monitorReader) {
            const {value, done} = await monitorReader.read();
            if (done) {
                break;
            }
            if (value && value.length) {
                if (dataHandler) {
                    dataHandler(value);
                }
                listeners.forEach(fn => fn(value));
            }
        }
    } catch (e) {
        // Cancelled when flashing or disconnecting, or the board left.
        failed = true;
    } finally {
        if (monitorReader) {
            try {
                monitorReader.releaseLock();
            } catch (e) {
                // ignore
            }
            monitorReader = null;
        }
    }
    return failed;
};

/**
 * Keep reading until the monitor stops. RESET on an ESP32-S3 takes its USB port away: when the board
 * is back, reading goes on. A board that stays away stops the monitor.
 */
const follow = async () => {
    session += 1;
    const mine = session;
    const current = () => isMonitoring && mine === session;
    while (await pump() && current()) {
        releaseWriter();
        const port = getPort();
        // Noise on the line ends the stream, not the port.
        if (!port || !port.readable) {
            await delay(LEFT_MS);
            const back = await waitForPort(COMES_BACK_MS);
            if (!current()) {
                return;
            }
            try {
                if (!back) {
                    throw new Error('The board is gone.');
                }
                await reopenPort(currentBaudRate);
            } catch (e) {
                if (current()) {
                    await releaseLocks();
                }
                return;
            }
        }
    }
};

/**
 * Bytes from the Arduino are forwarded to the existing Hardware Console.
 */
const setSerialDataHandler = handler => {
    dataHandler = handler;
};

/** Extra readers (for example the Cloud go-live checklist) that see the same bytes. */
const addSerialDataListener = fn => {
    listeners.add(fn);
    return () => listeners.delete(fn);
};

const startSerialMonitor = async (baudRate = 9600) => {
    if (!getPort()) {
        throw new Error('Connect your Arduino first (Web Serial).');
    }

    await releaseLocks();
    currentBaudRate = baudRate;
    await reopenPort(baudRate);
    await delay(50);

    isMonitoring = true;
    webSerialMonitorEvents.dispatchEvent(new Event(MONITOR_START));
    follow();
};

const stopSerialMonitor = async () => {
    await releaseLocks();
};

const writeSerialMonitor = async data => {
    const port = getPort();
    if (!port || !port.writable) {
        throw new Error('Serial port is not open.');
    }
    if (!monitorWriter) {
        if (port.writable.locked) {
            throw new Error('Serial port writer is locked.');
        }
        monitorWriter = port.writable.getWriter();
    }
    const bytes = typeof data === 'string' ?
        new TextEncoder().encode(data) :
        data;
    await monitorWriter.write(bytes);
};

const isSerialMonitoring = () => isMonitoring;
const getMonitorBaudRate = () => currentBaudRate;

const notifyFlashStarting = async () => {
    webSerialMonitorEvents.dispatchEvent(new Event(FLASH_START));
    await stopSerialMonitor();
};

const notifyFlashComplete = () => {
    webSerialMonitorEvents.dispatchEvent(new Event(FLASH_COMPLETE));
};

export {
    FLASH_START,
    FLASH_COMPLETE,
    MONITOR_START,
    MONITOR_STOP,
    webSerialMonitorEvents,
    addSerialDataListener,
    setSerialDataHandler,
    startSerialMonitor,
    stopSerialMonitor,
    writeSerialMonitor,
    isSerialMonitoring,
    getMonitorBaudRate,
    notifyFlashStarting,
    notifyFlashComplete
};
