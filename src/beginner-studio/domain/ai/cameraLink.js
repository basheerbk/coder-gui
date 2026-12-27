/**
 * How a program on the board sees through the laptop's camera. The board asks (TBAI1,Q,<key>) each time the program
 * needs an answer, and Studio writes one back (TBAI1,A,<number>). Studio never writes unasked: without a program that
 * asks, its text would land in the board's Python prompt.
 */
const QUESTION = 'TBAI1,Q,';
const ANSWER = 'TBAI1,A,';
// tbai.NOT_SURE.
const NOT_SURE = 9;

/**
 * Names the things a program knows, in order (8 hex digits). Studio answers with a thing's place in that order, so after
 * a change the program on the board has to be sent again.
 * @param {Array<{id: string}>} things what the AI was taught
 * @returns {string} the key in the program and in its questions
 */
const cameraKey = things => {
    let hash = 0x811c9dc5;
    const text = (things || []).map(t => t.id).join('|');
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
};

/** The line for the board. `thing` is null when the AI is not sure. */
const answerLine = (things, thing) => {
    const at = thing ? things.findIndex(t => t.id === thing.id) : -1;
    return `${ANSWER}${at === -1 ? NOT_SURE : at + 1}\n`;
};

/**
 * One blurry picture must not flick a light: an answer counts once two looks in a row agree.
 * @param {{now: string|null, next: string|null}|null} seen the last result of this function
 * @param {string} id thing id, or 'unsure'
 * @returns {{now: string|null, next: string|null}} `now` is the answer that counts
 */
const settle = (seen, id) => {
    if (!seen || seen.next === id) {
        return {now: id, next: id};
    }
    return {now: seen.now, next: id};
};

/**
 * Takes the board's questions out of what Board messages shows; they come several times a second and mean nothing to a
 * person. A piece that could still become a question is held back until the rest arrives.
 * @returns {Function} text in, text to show out
 */
const hideQuestions = () => {
    let held = '';
    return chunk => {
        const lines = (held + chunk).split('\n');
        const last = lines.pop();
        const maybe = last && (last.indexOf(QUESTION) === 0 || QUESTION.indexOf(last) === 0);
        held = maybe ? last : '';
        const shown = lines.filter(line => line.indexOf(QUESTION) !== 0).map(line => `${line}\n`);
        return shown.join('') + (maybe ? '' : last);
    };
};

export {answerLine, cameraKey, hideQuestions, settle};
