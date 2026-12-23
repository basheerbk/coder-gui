// EN held low this long restarts the ESP32.
const RESET_HOLD_MS = 100;

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Restart an ESP32 into its program. The auto-reset circuit drives GPIO 0 from DTR and EN from
 * RTS (both inverted): DTR low keeps GPIO 0 high, so the board boots normally even if a USB-serial
 * board was sitting in its flashing mode after being plugged in.
 *
 * DTR is set again after each RTS: Windows passes RTS on to a board with its own USB (ESP32-S3)
 * only together with the next DTR, and Chrome sets DTR first when both are in one call.
 * @param {SerialPort} port open port
 * @returns {Promise<boolean>} false when the driver refused the signals
 */
const restartBoard = async port => {
    try {
        await port.setSignals({requestToSend: true});
        await port.setSignals({dataTerminalReady: false});
    } catch (e) {
        return false;
    }
    try {
        await delay(RESET_HOLD_MS);
    } finally {
        try {
            await port.setSignals({requestToSend: false});
            await port.setSignals({dataTerminalReady: false});
        } catch (e) {
            // Port closed meanwhile: closing releases RTS too.
        }
    }
    return true;
};

export {RESET_HOLD_MS};
export default restartBoard;
