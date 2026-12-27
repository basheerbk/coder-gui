/** Finds the words someone picked among those the camera read. */
const MIN_SURE = 55;

const plain = text => String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Is it the same word, with one letter wrong at most? Short words have to be exact: SHOP is not STOP. */
const sameWord = (read, word) => {
    if (read === word) {
        return true;
    }
    if (word.length < 5 || Math.abs(read.length - word.length) > 1) {
        return false;
    }
    let i = 0;
    while (i < Math.min(read.length, word.length) && read[i] === word[i]) {
        i++;
    }
    const [a, b] = [read.slice(i), word.slice(i)];
    return a.slice(1) === b.slice(1) || a.slice(1) === b || a === b.slice(1);
};

const around = boxes => {
    const x = Math.min(...boxes.map(b => b.x));
    const y = Math.min(...boxes.map(b => b.y));
    return {x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y};
};

/**
 * @param {Array<{text: string, sure: number, box: {x, y, w, h}}>} read what the reader found, in reading order
 * @param {Array<{id: string, name: string}>} wanted the words to look for; one can be several ("LIGHT ON")
 * @returns {{id: string, box: {x, y, w, h}}|null} the biggest one of them
 */
const findWord = (read, wanted) => {
    const words = read.filter(w => w.sure >= MIN_SURE && plain(w.text));
    let best = null;
    wanted.forEach(({id, name}) => {
        const word = plain(name);
        if (!word) {
            return;
        }
        const n = String(name).split(/\s+/).filter(plain).length;
        for (let i = 0; i + n <= words.length; i++) {
            const run = words.slice(i, i + n);
            if (sameWord(run.map(w => plain(w.text)).join(''), word)) {
                const box = around(run.map(w => w.box));
                if (!best || box.h > best.box.h) {
                    best = {id, box};
                }
            }
        }
    });
    return best;
};

export {findWord, sameWord};
