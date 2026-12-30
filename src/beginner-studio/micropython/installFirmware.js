import {flashEspImagesOnPort} from '../../lib/web-serial/esptool-flash';
import {getPort, isConnected, waitForOtherPort} from '../../lib/web-serial/web-serial-port';
import board from '../domain/board';

import {WRONG_BOARD} from './boardInfo';
import {HOLD_BOOT} from './holdBoot';

const ESP_IMAGE_MAGIC = 0xE9;
// The .bin is the whole flash from address 0: the bootloader, then these.
const PARTITIONS = 0x8000;
const OTA_DATA = 0xe000;
const APP = 0x10000;
// esp_image_header_t.chip_id
const CHIP_ID_OFFSET = 12;

// A chip that takes the signals answers within 2 seconds. On some laptops, and with some programs on the board,
// they do not arrive: then BOOT and RESET do the same by hand.
const HINT_MS = 6000;
const BY_HAND_MS = 90000;
// The board hears that it left USB a moment after the writing failed.
const LEFT_MS = 1500;
const TRIES = 4;

const GONE = 'The board is not on USB any more. Plug it in, click Try again, ' +
    'then choose the one that starts with USB JTAG.';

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
            'Check your internet, then try again.');
    }
    if (!response.ok) {
        throw new Error(`Could not download the TinkerBit firmware (HTTP ${response.status}). ` +
            'Reload the page, then try again.');
    }
    const buffer = await response.arrayBuffer();
    const hash = toHex(await crypto.subtle.digest('SHA-256', buffer));
    if (hash !== board.firmware.sha256) {
        throw new Error('The downloaded TinkerBit firmware is damaged. ' +
            'Reload the page, then try again.');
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
 * A board that starts again on the way (BOOT and RESET, a new board without a program) is another port
 * afterwards, so this goes on with that one.
 * @param {SerialPort} port Web Serial port
 * @param {Function} onProgress (text, percent); the text is HOLD_BOOT while it needs the student
 * @param {Function} onLog (text)
 * @returns {Promise<SerialPort>} the port the board was on last
 */
const installFirmware = async (port, onProgress, onLog) => {
    const log = onLog || (() => {});
    const progress = onProgress || (() => {});
    // Before the board is touched: without internet nothing changes.
    const images = await loadBundledFirmware();
    let on = port;
    for (let left = TRIES; ; left--) {
        let answered = false;
        let refused = false;
        const hint = setTimeout(() => {
            if (!answered) progress(HOLD_BOOT, 5);
        }, HINT_MS);
        try {
            await flashEspImagesOnPort(on, {
                forChip: chipName => {
                    answered = true;
                    if (chipName !== board.chip.name) {
                        refused = true;
                        log(`The chip on this board is ${chipName}\r\n`);
                        throw new Error(WRONG_BOARD);
                    }
                    log(`Installing ${board.firmware.name}\r\n`);
                    return {images};
                }
            }, progress, onLog);
            return on;
        } catch (err) {
            // Also when that board could not be restarted afterwards.
            if (refused) {
                throw new Error(WRONG_BOARD);
            }
            if (left <= 1) {
                throw err;
            }
            log(`${err.message}\r\n`);
            if (!answered && getPort() === on) {
                progress(HOLD_BOOT, 5);
            }
            const next = await waitForOtherPort(on, answered ? LEFT_MS : BY_HAND_MS);
            if (!next && isConnected()) {
                throw err;
            }
            if (!next) {
                throw new Error(GONE);
            }
            on = next;
        } finally {
            clearTimeout(hint);
        }
    }
};

export {
    firmwareImages,
    forgetBundledFirmware,
    installFirmware,
    loadBundledFirmware
};
