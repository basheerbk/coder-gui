import {isWebSerialSupported} from './supported-browsers';
import {normalizeWebSerialError} from './errors';

// Espressif's USB vendor id: the ESP32-S3's own USB, with no USB-serial chip in between.
const ESPRESSIF_USB = 0x303A;

let activePort = null;
let activeLabel = null;
// USB ids of the board that left by itself: unplugged, or an ESP32-S3 that restarted.
let lostIds = null;
let listening = false;
const watchers = new Set();

const SERIAL_FILTERS = [
    {usbVendorId: 0x2341}, // Arduino
    {usbVendorId: 0x2A03}, // Arduino.org
    {usbVendorId: 0x1B4F}, // SparkFun
    {usbVendorId: 0x16C0}, // Van Ooijen / some clones
    {usbVendorId: 0x1A86}, // WCH CH340 / CH9102
    {usbVendorId: 0x0403}, // FTDI
    {usbVendorId: 0x10C4}, // Silicon Labs CP210x
    {usbVendorId: ESPRESSIF_USB} // Espressif USB-JTAG/serial (ESP32-S3)
];

const serialOpenOptions = baudRate => ({
    baudRate,
    dataBits: 8,
    stopBits: 1,
    parity: 'none',
    bufferSize: 65536,
    flowControl: 'none'
});

const formatPortLabel = port => {
    const info = port.getInfo();
    const vid = info.usbVendorId != null ? info.usbVendorId.toString(16).padStart(4, '0') : '????';
    const pid = info.usbProductId != null ? info.usbProductId.toString(16).padStart(4, '0') : '????';
    return `WebSerial ${vid}:${pid}`;
};

const usbIds = port => {
    const info = port.getInfo();
    return `${info.usbVendorId}:${info.usbProductId}`;
};

const adopt = port => {
    activePort = port;
    activeLabel = formatPortLabel(port);
    lostIds = null;
};

// Chrome sends these events to the port itself; its first versions put the port in event.port.
const portOf = event => event.port || event.target;

const onDisconnect = event => {
    if (!activePort || portOf(event) !== activePort) {
        return;
    }
    lostIds = usbIds(activePort);
    activePort = null;
    activeLabel = null;
    watchers.forEach(fn => fn());
};

// A board that comes back is a new port object, and Chrome still allows it if the board has a USB
// serial number (an ESP32-S3 does). The old object never opens again.
const onConnect = event => {
    if (activePort || !lostIds || usbIds(portOf(event)) !== lostIds) {
        return;
    }
    adopt(portOf(event));
    watchers.forEach(fn => fn());
};

const listenForBoards = () => {
    if (listening || !navigator.serial || typeof navigator.serial.addEventListener !== 'function') {
        return;
    }
    listening = true;
    navigator.serial.addEventListener('disconnect', onDisconnect);
    navigator.serial.addEventListener('connect', onConnect);
};

/**
 * Hear when the board leaves USB by itself, and when the same board comes back.
 * @param {Function} fn called with nothing; ask isConnected() which one it was
 * @returns {Function} stops listening
 */
const onPortChange = fn => {
    watchers.add(fn);
    return () => watchers.delete(fn);
};

// A chip with its own USB leaves within 0.1 s of a restart and is back 0.4 s later.
const LEAVES_MS = 1500;
const COMES_BACK_MS = 10000;

const delay = ms => new Promise(r => setTimeout(r, ms));

const safeClose = async port => {
    if (!port) {
        return;
    }
    try {
        if (port.readable || port.writable) {
            await port.close();
        }
    } catch (e) {
        // already closed / still locked
    }
};

const openWithRetry = async (port, baudRate, attempts = 3) => {
    let lastErr = null;
    for (let i = 0; i < attempts; i++) {
        await safeClose(port);
        // Windows USB-serial often needs a beat after close before reopen.
        await delay(i === 0 ? 150 : 400 * i);
        try {
            await port.open(serialOpenOptions(baudRate));
            return port;
        } catch (err) {
            lastErr = err;
        }
    }
    throw new Error(normalizeWebSerialError(lastErr));
};

const requestAndOpenPort = async (baudRate = 115200) => {
    if (!isWebSerialSupported()) {
        throw new Error('Web Serial is not supported in this browser. Use Chrome or Edge on a computer.');
    }
    if (activePort) {
        await closePort();
    }
    let port;
    try {
        port = await navigator.serial.requestPort({filters: SERIAL_FILTERS});
    } catch (err) {
        throw new Error(normalizeWebSerialError(err));
    }
    await openWithRetry(port, baudRate);
    adopt(port);
    listenForBoards();
    return {port, label: activeLabel};
};

/**
 * The board this browser was allowed to use before, so that nobody has to choose it again after a reload.
 * @param {number} usbVendorId the board's maker
 * @param {number} [baudRate] speed
 * @returns {Promise<?SerialPort>} null when there is none, more than one, or it cannot be opened
 */
const openKnownPort = async (usbVendorId, baudRate = 115200) => {
    if (activePort || !navigator.serial || typeof navigator.serial.getPorts !== 'function') {
        return activePort;
    }
    try {
        const known = (await navigator.serial.getPorts()).filter(port => port.getInfo().usbVendorId === usbVendorId);
        if (known.length !== 1) {
            return null;
        }
        await openWithRetry(known[0], baudRate);
        adopt(known[0]);
        listenForBoards();
        return known[0];
    } catch (err) {
        return null;
    }
};

const openExistingPort = async (baudRate = 115200) => {
    if (!activePort) {
        throw new Error('No Web Serial port selected.');
    }
    if (!activePort.readable) {
        await openWithRetry(activePort, baudRate);
    }
    return activePort;
};

const reopenPort = async (baudRate = 115200) => {
    if (!activePort) {
        throw new Error('No Web Serial port selected.');
    }
    await openWithRetry(activePort, baudRate);
    return activePort;
};

const closePort = async (options = {}) => {
    const forget = options.forget !== false;
    await safeClose(activePort);
    if (forget) {
        activePort = null;
        activeLabel = null;
        lostIds = null;
    }
};

/**
 * Wait for a board that left USB by itself to come back.
 * @param {number} ms how long
 * @returns {Promise<SerialPort|null>} its port, not opened yet; null when no board came back
 */
const waitForPort = ms => new Promise(resolve => {
    if (activePort || !lostIds) {
        resolve(activePort);
        return;
    }
    let stop = null;
    const timer = setTimeout(() => {
        stop();
        resolve(null);
    }, ms);
    stop = onPortChange(() => {
        if (activePort) {
            clearTimeout(timer);
            stop();
            resolve(activePort);
        }
    });
});

const getPort = () => activePort;

/**
 * Wait until a board whose chip was told to restart is there again. Only a chip with its own USB
 * leaves; the others are ready at once.
 * @param {SerialPort} port the port it was on before the restart
 * @returns {Promise<SerialPort|null>} its port now, not opened yet; null when it stayed away
 */
const waitForRestart = async port => {
    if (port.getInfo().usbVendorId === ESPRESSIF_USB) {
        const end = Date.now() + LEAVES_MS;
        while (getPort() === port && Date.now() < end) {
            await delay(50);
        }
    }
    return waitForPort(COMES_BACK_MS);
};

/**
 * Wait until somebody has restarted the board by hand: it leaves USB and comes back as another port.
 * @param {SerialPort} port the port it was on
 * @param {number} ms how long to wait until it leaves; then it has 10 seconds to come back
 * @returns {Promise<SerialPort|null>} its port now, not opened yet; null when nothing happened, or when the board
 *   left and this browser does not see it again (isConnected() is false then)
 */
const waitForOtherPort = async (port, ms) => {
    const end = Date.now() + ms;
    let left = 0;
    while (left || Date.now() < end) {
        if (activePort && activePort !== port) {
            return activePort;
        }
        left = activePort ? 0 : (left || Date.now());
        if (left && Date.now() - left > COMES_BACK_MS) {
            return null;
        }
        await delay(100);
    }
    return null;
};

const getPortLabel = () => activeLabel;
const isConnected = () => Boolean(activePort);

const resetBootloader = async port => {
    try {
        await port.setSignals({dataTerminalReady: false, requestToSend: false});
        await new Promise(r => setTimeout(r, 250));
        await port.setSignals({dataTerminalReady: true, requestToSend: true});
        await new Promise(r => setTimeout(r, 50));
    } catch (e) {
        // Some Windows USB-serial drivers ignore setSignals; open() still resets.
    }
};

export {
    ESPRESSIF_USB,
    onPortChange,
    waitForOtherPort,
    waitForPort,
    waitForRestart,
    requestAndOpenPort,
    openKnownPort,
    openExistingPort,
    reopenPort,
    closePort,
    getPort,
    getPortLabel,
    isConnected,
    resetBootloader,
    formatPortLabel,
    SERIAL_FILTERS
};
