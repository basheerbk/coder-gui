import {flashEspImagesOnPort} from '../../lib/web-serial/esptool-flash';
import {BOARDS, DEFAULT_BOARD, activeBoard} from '../domain/boards';

const ESP_IMAGE_MAGIC = 0xE9;
// A MicroPython .bin is one image meant for the board's firmware address: bootloader, then these.
const PARTITIONS = 0x8000;
const OTA_DATA = 0xe000;
const APP = 0x10000;
// esp_image_header_t.chip_id
const CHIP_ID_OFFSET = 12;

/** Flash images by board id. */
let bundled = {};

const toBase64 = bytes => {
    let text = '';
    for (let i = 0; i < bytes.length; i += 8192) {
        text += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(text);
};

const toHex = buffer => Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

/**
 * Split a MicroPython .bin into the pieces the Studio flasher writes. The 0xe000 piece is part
 * of the .bin, so the flasher does not erase Arduino's otadata over MicroPython's flash.
 * @param {Uint8Array} bin whole MicroPython firmware file
 * @param {object} [board] the board it must be for (domain/boards)
 * @returns {Array<{address: number, data: string, name: string}>} flash images
 */
const firmwareImages = (bin, board = activeBoard()) => {
    const {chip, firmware: {address}} = board;
    const partitions = PARTITIONS - address;
    const otaData = OTA_DATA - address;
    const app = APP - address;
    const otherChip = at => bin[at + CHIP_ID_OFFSET] !== chip.id || bin[at + CHIP_ID_OFFSET + 1] !== 0;
    const wrongChip = () => {
        const example = BOARDS.find(other => other.chip.id !== chip.id).chip.name;
        return new Error(`This MicroPython firmware is for a different chip (for example ${example}).`);
    };
    if (bin.length > CHIP_ID_OFFSET + 1 && bin[0] === ESP_IMAGE_MAGIC && otherChip(0)) {
        throw wrongChip();
    }
    if (bin.length <= app || bin[0] !== ESP_IMAGE_MAGIC || bin[app] !== ESP_IMAGE_MAGIC) {
        throw new Error(`This is not a MicroPython firmware file for ${chip.name}.`);
    }
    if (bin[partitions] !== 0xAA || bin[partitions + 1] !== 0x50) {
        throw new Error('This MicroPython firmware has no partition table at 0x8000.');
    }
    if (otherChip(app)) {
        throw wrongChip();
    }
    return [
        {address, data: toBase64(bin.subarray(0, otaData)), name: 'bootloader + partitions'},
        {address: OTA_DATA, data: toBase64(bin.subarray(otaData, app)), name: 'MicroPython'},
        {address: APP, data: toBase64(bin.subarray(app)), name: 'MicroPython app'}
    ];
};

/**
 * Download the board's bundled firmware once per session and check it is the file we tested.
 * @param {object} [board] a board (domain/boards)
 * @returns {Promise<Array<object>>} flash images for flashEspImagesOnPort
 */
const loadBundledFirmware = async (board = activeBoard()) => {
    if (bundled[board.id]) return bundled[board.id];
    let response;
    try {
        response = await fetch(board.firmware.url);
    } catch (e) {
        throw new Error('Could not download the TinkerBit firmware. ' +
            'Check your internet, then press Update board again.');
    }
    if (!response.ok) {
        throw new Error(`Could not download the TinkerBit firmware (HTTP ${response.status}). ` +
            'Reload the page, then press Update board again.');
    }
    const buffer = await response.arrayBuffer();
    const hash = toHex(await crypto.subtle.digest('SHA-256', buffer));
    if (hash !== board.firmware.sha256) {
        throw new Error('The downloaded TinkerBit firmware is damaged. ' +
            'Reload the page, then press Update board again.');
    }
    bundled[board.id] = firmwareImages(new Uint8Array(buffer), board);
    return bundled[board.id];
};

const forgetBundledFirmware = () => {
    bundled = {};
};

/**
 * Write the TinkerBit firmware to the board on the port, whatever board the open project is for:
 * its chip picks the file, so the wrong one is never written. Closes the port, like every esptool
 * flash.
 * @param {SerialPort} port Web Serial port
 * @param {Function} onProgress (text, percent)
 * @param {Function} onLog (text)
 * @returns {Promise<object>} the board (domain/boards) it found
 */
const installFirmware = async (port, onProgress, onLog) => {
    // Get the likely file before the board is touched: without internet nothing changes.
    const {usbVendorId} = port.getInfo();
    await loadBundledFirmware(BOARDS.find(board => board.usbVendorId === usbVendorId) || DEFAULT_BOARD);
    let found = null;
    await flashEspImagesOnPort(port, {
        forChip: async chipName => {
            found = BOARDS.find(board => board.chip.name === chipName);
            if (!found) {
                throw new Error(`This board is not a TinkerBit board (its chip is ${chipName}).`);
            }
            if (onLog) onLog(`Installing ${found.firmware.name} for the ${found.name}\r\n`);
            return {images: await loadBundledFirmware(found)};
        }
    }, onProgress, onLog);
    return found;
};

export {
    firmwareImages,
    forgetBundledFirmware,
    installFirmware,
    loadBundledFirmware
};
