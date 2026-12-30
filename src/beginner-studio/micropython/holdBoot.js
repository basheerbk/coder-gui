// The board does not switch to its flashing mode by itself, so the student does it.
const HOLD_BOOT = 'Hold BOOT on the board, press RESET once, then let go of BOOT.';

const GOES_ON = 'Studio goes on by itself after that.';

/**
 * Does getting the board ready wait for the student?
 * @param {{phase: string, message: string}} update from useBoardUpload
 * @returns {boolean} true while the three steps have to be shown
 */
const needsBoot = update => Boolean(update) && update.phase === 'installing' &&
    String(update.message).indexOf(HOLD_BOOT) !== -1;

export {GOES_ON, HOLD_BOOT, needsBoot};
