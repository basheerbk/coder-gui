/**
 * Plain-language upload status for Beginner Studio. The raw text from the board and esptool stays
 * available under "Details"; beginners only see these short lines.
 */

import {HOLD_BOOT} from '../micropython/holdBoot';

/** What the gold button says, for every text that points to it. */
const SEND = 'Put it on my board';
const GET_READY = 'Get my board ready (1 minute)';

const RESTART_TIP = 'Tip: press RESET on the board once, then try again.';

const ERRORS = [
    {re: /chrome or edge|not supported/i, text: 'Open this page in Chrome or Edge on a computer to upload.'},
    // The board's own error line is the most useful thing to show.
    {re: /^your program stopped:/i,
        raw: true,
        tip: 'Your program reached the board but stopped with this error. Check your blocks, then send it again.'},
    {re: /does not have micropython/i,
        ready: true,
        text: 'Your board is new to Studio. Get it ready first.',
        tip: 'You do this one time. It erases what is on the board now; your project here stays.'},
    {re: /needs the tinkerbit firmware|older tinkerbit firmware/i,
        ready: true,
        text: 'Your board needs an update first.',
        tip: 'It erases the program on the board; your project here stays.'},
    // Above the BOOT line further down: holding BOOT is what put the board in this state.
    {re: /waiting for new firmware/i,
        raw: true,
        ready: true,
        tip: 'Is it a new board? Then get it ready. That erases what is on the board now.'},
    {re: /not on usb any more|click the button once more/i, raw: true},
    {re: /studio works only with/i, raw: true, tip: 'Plug in your TinkerBit board, then try again.'},
    {re: /(micropython|tinkerbit) firmware|different chip/i, raw: true},
    {re: /micropython did not start|did not come back/i, raw: true},
    {re: /stopped answering/i, text: 'The board stopped answering. Check the USB cable, then try again.'},
    {re: /https|secure context/i, text: 'Open TinkerBit from https://tinkerbit.io to upload.'},
    {re: /no port selected|did not select|no web serial port/i,
        text: 'Choose your board in Chrome’s list. It starts with USB JTAG.',
        tip: 'Is it not in the list? Plug it in with the USB cable, then try again. Some charging cables do not work.'},
    {re: /already in progress/i, text: 'Studio is already sending a program. Wait for it to finish.'},
    // "Cannot reach the compile server" is web-serial/errors.js's text for any failed download.
    {re: /cannot reach|failed to fetch|network|load failed/i,
        text: 'Cannot reach TinkerBit to get your program ready. Check the internet and try again.'},
    {re: /busy|in use|locked|already open|failed to open serial/i,
        text: 'Close other apps using the board (like Arduino IDE), then try again.'},
    // Only getting a board ready needs the chip's flashing mode. With the board on its own USB, BOOT counts when it starts.
    {re: /download mode|boot|timed out|could not enter|failed to connect with the device|wrong boot mode/i,
        text: 'Hold BOOT on the board, press RESET once, then let go of BOOT. Then try again.',
        tip: 'Still stuck? Try another USB port or cable.'},
    {re: /connect your board first/i, text: 'Plug in your board with the USB cable, then try again.'},
    {re: /no code|code is empty|add blocks/i, text: 'Add some blocks first.'},
    {re: /cancel/i, text: 'Stopped.'}
];

const UNKNOWN_ERROR = 'Something went wrong. Check the USB cable and try again.';

const busyText = message => {
    const m = String(message || '');
    if (/hold boot/i.test(m)) {
        return HOLD_BOOT;
    }
    if (/cancel/i.test(m)) {
        return 'Stopping…';
    }
    if (/^micropython:/i.test(m)) {
        return 'Putting the TinkerBit firmware on your board (about a minute)…';
    }
    if (/checking your board/i.test(m)) {
        return 'Checking your board…';
    }
    if (/library/i.test(m)) {
        return 'Setting up your board (first time only)…';
    }
    if (/sending your program/i.test(m)) {
        return 'Sending to your board…';
    }
    if (/starting your program/i.test(m)) {
        return 'Starting your program…';
    }
    if (/complete/i.test(m)) {
        return 'Almost done…';
    }
    if (/flash|writing|image|page/i.test(m)) {
        return 'Sending to your board…';
    }
    if (/bootloader|reset|sync/i.test(m)) {
        return 'Waking up your board…';
    }
    return 'Getting your program ready…';
};

/**
 * @param {{phase: string, message: string, connected: boolean, supported: boolean}} state upload hook state
 * @returns {{tone: string, text: string, tip: string, ready: boolean}} tone is idle | busy | ok | error; ready: true
 *   when the board has to be got ready (new firmware) before it can take a program
 */
const friendlyUpload = ({phase, message, connected, supported}) => {
    if (!supported) {
        return {
            tone: 'error',
            text: ERRORS[0].text,
            tip: 'To take your project along, open My projects and save it to a file.'
        };
    }
    if (phase === 'connecting') {
        return {tone: 'busy', text: 'Choose the one that starts with USB JTAG', tip: ''};
    }
    if (phase === 'uploading') {
        return {tone: 'busy', text: busyText(message), tip: ''};
    }
    if (phase === 'success') {
        return {tone: 'ok', text: 'Done! Your board is running your program.', tip: ''};
    }
    if (phase === 'error') {
        const hit = ERRORS.find(e => e.re.test(String(message || '')));
        return {
            tone: 'error',
            text: hit ? (hit.raw ? String(message) : hit.text) : UNKNOWN_ERROR,
            tip: hit ? (hit.tip || '') : RESTART_TIP,
            ready: Boolean(hit && hit.ready)
        };
    }
    return {tone: 'idle', text: connected ? 'Board connected' : '', tip: ''};
};

export {GET_READY, RESTART_TIP, SEND, friendlyUpload};
