/**
 * How a program on the board sees through the laptop's camera. The board asks (TBAI1,Q,<key>) each time the program
 * needs an answer, and Studio writes one back (TBAI1,A,<number>, and where it is: ,<x>,<y>,<size> from 0 to 100). Studio
 * never writes unasked: without a program that
 * asks, its text would land in the board's Python prompt.
 */
const QUESTION = 'TBAI1,Q,';
const ANSWER = 'TBAI1,A,';
// tbai.NOTHING and tbai.NOT_SURE.
const NOTHING = 0;
const NOT_SURE = 9;

/**
 * Names the things a program knows, in order (8 hex digits). Studio answers with a thing's place in that order, so after
 * a change the program on the board has to be sent again.
 * @param {Array<{id: string}>} things what the AI was taught
 * @param {string} [look] what the camera looks for
 * @returns {string} the key in the program and in its questions
 */
const cameraKey = (things, look) => {
    let hash = 0x811c9dc5;
    const text = (look && look !== 'any' ? `${look}:` : '') + (things || []).map(t => t.id).join('|');
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
};

/**
 * The line for the board.
 * @param {Array<{id: string}>} things what the AI knows
 * @param {string} id a thing's id, 'nothing' or 'unsure'
 * @param {{x: number, y: number, size: number}|null} [place] where it is, 0-100, for looks that know
 * @returns {string} TBAI1,A,...
 */
const answerLine = (things, id, place) => {
    const at = things.findIndex(t => t.id === id);
    const n = at === -1 ? (id === 'nothing' ? NOTHING : NOT_SURE) : at + 1;
    return `${ANSWER}${[n].concat(place ? [place.x, place.y, place.size] : []).join(',')}\n`;
};

const percent = v => Math.round(100 * Math.max(0, Math.min(1, v)));

/**
 * Where something is, as a student sees it: 0 is left in the mirrored picture and at the bottom. It glides, so that a
 * servo does not jump. When nothing is there it stays where it was, with size 0.
 * @param {{x, y, size}|null} before the last result of this function
 * @param {{x, y, w, h}|null} box parts of the picture, 0-1 from the top left
 * @param {boolean} mirrored is the picture on the screen turned round?
 * @returns {{x: number, y: number, size: number}} 0-100 each
 */
const placeOf = (before, box, mirrored) => {
    if (!box) {
        return {x: before ? before.x : 50, y: before ? before.y : 50, size: 0};
    }
    const across = box.x + (box.w / 2);
    const now = {x: percent(mirrored ? 1 - across : across), y: percent(1 - box.y - (box.h / 2)), size: percent(Math.sqrt(box.w * box.h))};
    if (!before || !before.size) {
        return now;
    }
    const glide = key => (Math.abs(now[key] - before[key]) < 2 ? now[key] : Math.round((now[key] + before[key]) / 2));
    return {x: glide('x'), y: glide('y'), size: glide('size')};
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

export {answerLine, cameraKey, hideQuestions, placeOf, settle};
