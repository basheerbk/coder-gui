import {RESTART_TIP, friendlyUpload} from '../../../src/beginner-studio/domain/friendlyUpload';
import {normalizeWebSerialError} from '../../../src/lib/web-serial/errors';

const base = {phase: 'idle', message: '', connected: false, supported: true};
const at = (phase, message) => friendlyUpload(Object.assign({}, base, {phase, message}));

describe('friendlyUpload', () => {
    test('progress steps become plain words', () => {
        expect(at('uploading', 'Checking your board…').text).toBe('Checking your board…');
        expect(at('uploading', 'Sending your program…').text).toBe('Sending to your board…');
        expect(at('uploading', 'Opening bootloader (classic)…').text).toBe('Waking up your board…');
        expect(at('uploading', 'Flashing ESP32…').text).toBe('Sending to your board…');
        expect(at('uploading', 'Hold BOOT on the board now…').text).toBe('Hold the BOOT button on the board now…');
    });

    test('success and idle', () => {
        expect(at('success', 'Upload complete').tone).toBe('ok');
        expect(friendlyUpload(Object.assign({}, base, {connected: true})).text).toBe('Board connected');
    });

    test('known errors map to short advice without the tip spam', () => {
        const busy = at('error', normalizeWebSerialError(new Error('Failed to open serial port')));
        expect(busy.text).toMatch(/Close other apps/);
        expect(busy.tip).toBe('');

        const noPort = at('error', 'No port selected by the user.');
        expect(noPort.text).toBe('Choose your board in Chrome’s list. It starts with USB JTAG.');
        expect(noPort.tip).toContain('USB cable');

        const boot = at('error', normalizeWebSerialError(new Error('Failed to connect with the device')));
        expect(boot.text).toMatch(/^Hold BOOT on the board, press RESET once, then let go of BOOT\./);
        expect(boot.tip).toMatch(/another USB port or cable/);
    });

    test('a download without internet is not blamed on the BOOT button', () => {
        const msg = normalizeWebSerialError(new TypeError('Failed to fetch'));
        expect(at('error', msg).text).toMatch(/Cannot reach TinkerBit/);
    });

    test('unknown errors get the generic message and the tip to press RESET', () => {
        const r = at('error', 'esptool exploded 0x42');
        expect(r.text).toBe('Something went wrong. Check the USB cable and try again.');
        expect(r.tip).toBe(RESTART_TIP);
    });

    test('unsupported browser', () => {
        expect(friendlyUpload(Object.assign({}, base, {supported: false})).text).toMatch(/Chrome or Edge/);
    });
});
