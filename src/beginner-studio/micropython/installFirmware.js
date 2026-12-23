import {flashEspImagesOnPort} from '../../lib/web-serial/esptool-flash';
import board from '../domain/board';

import {WRONG_BOARD} from './boardInfo';

const ESP_IMAGE_MAGIC = 0xE9;
// The .bin is the whole flash from address 0: the bootloader, then these.
const PARTITIONS = 0x8000;
const OTA_DATA = 0xe000;
const APP = 0x10000;
// esp_image_header_t.chip_id
const CHIP_ID_OFFSET = 12;

let bundled = null;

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
 * @returns {Array<{address: number, data: string, name: string}>} flash images
 */
const firmwareImages = bin => {
    const {chip} = board;
    const otherChip = at => bin[at + CHIP_ID_OFFSET] !== chip.id || bin[at + CHIP_ID_OFFSET + 1] !== 0;
    if (bin.length > CHIP_ID_OFFSET + 1 && bin[0] === ESP_IMAGE_MAGIC && otherChip(0)) {
        throw new Error(`This MicroPython firmware is for a different chip, not the ${chip.name}.`);
    }
    if (bin.length <= APP || bin[0] !== ESP_IMAGE_MAGIC || bin[APP] !== ESP_IMAGE_MAGIC) {
        throw new Error(`This is not a MicroPython firmware file for the ${chip.name}.`);
    }
    if (bin[PARTITIONS] !== 0xAA || bin[PARTITIONS + 1] !== 0x50) {
        throw new Error('This MicroPython firmware has no partition table at 0x8000.');
    }
    if (otherChip(APP)) {
        throw new Error(`This MicroPython firmware is for a different chip, not the ${chip.name}.`);
    }
    return [
        {address: 0, data: toBase64(bin.subarray(0, OTA_DATA)), name: 'bootloader + partitions'},
        {address: OTA_DATA, data: toBase64(bin.subarray(OTA_DATA, APP)), name: 'MicroPython'},
        {address: APP, data: toBase64(bin.subarray(APP)), name: 'MicroPython app'}
    ];
};

/**
 * Download the bundled firmware once per session and check it is the file we tested.
 * @returns {Promise<Array<object>>} flash images for flashEspImagesOnPort
 */
const loadBundledFirmware = async () => {
    if (bundled) return bundled;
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
    bundled = firmwareImages(new Uint8Array(buffer));
    return bundled;
};

const forgetBundledFirmware = () => {
    bundled = null;
};

/**
 * Write the TinkerBit firmware to the board on the port. Nothing is written to a board with another
 * chip. Closes the port, like every esptool flash.
 * @param {SerialPort} port Web Serial port
 * @param {Function} onProgress (text, percent)
 * @param {Function} onLog (text)
 */
const installFirmware = async (port, onProgress, onLog) => {
    const log = onLog || (() => {});
    // Before the board is touched: without internet nothing changes.
    const images = await loadBundledFirmware();
    await flashEspImagesOnPort(port, {
        forChip: chipName => {
            if (chipName !== board.chip.name) {
                log(`The chip on this board is ${chipName}\r\n`);
                throw new Error(WRONG_BOARD);
            }
            log(`Installing ${board.firmware.name}\r\n`);
            return {images};
        }
    }, onProgress, onLog);
};

export {
    firmwareImages,
    forgetBundledFirmware,
    installFirmware,
    loadBundledFirmware
};
