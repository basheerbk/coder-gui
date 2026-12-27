import {outstanding} from './shape';

/**
 * Takes everything out of the picture that cannot be a letter: the edge of the paper, the table, shadows. What is left
 * is black on white, which the text reader is made for.
 */
// Parts of the picture's height or width.
const MIN_TALL = 0.04;
const MAX_TALL = 0.6;
const MAX_WIDE = 0.5;
// The reader is best at letters about this many dots tall.
const TALL = 44;
const MAX_PARTS = 400;

const holds = (a, b) => a.x0 < b.x0 && a.y0 < b.y0 && a.x1 > b.x1 && a.y1 > b.y1;

/** The connected patches of a mask, with their boxes and how dark they are; label tells which one a dot belongs to. */
const patches = (mask, values, width, height) => {
    const label = new Int32Array(width * height);
    const queue = new Int32Array(width * height);
    const parts = [];
    for (let start = 0; start < mask.length; start++) {
        if (!mask[start] || label[start]) {
            continue;
        }
        const id = parts.length + 1;
        const part = {id, x0: width, x1: 0, y0: height, y1: 0, dots: 0, value: 0};
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        label[start] = id;
        while (head < tail) {
            const i = queue[head++];
            const x = i % width;
            const y = (i - x) / width;
            part.value += values[i];
            part.x0 = Math.min(part.x0, x);
            part.x1 = Math.max(part.x1, x);
            part.y0 = Math.min(part.y0, y);
            part.y1 = Math.max(part.y1, y);
            for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
                for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
                    const n = (ny * width) + nx;
                    if (mask[n] && !label[n]) {
                        label[n] = id;
                        queue[tail++] = n;
                    }
                }
            }
        }
        part.dots = tail;
        part.value /= tail;
        parts.push(part);
    }
    return {label, parts};
};

/**
 * @param {Uint8ClampedArray} pixels r, g, b, a for each dot
 * @param {number} width dots in a row
 * @param {number} height rows
 * @param {number} sign 1 for dark letters, -1 for light ones
 * @returns {{dots: Uint8ClampedArray, box: {x, y, w, h}, zoom: number}|null} the clean picture, the part of it with
 *   letters and how much to enlarge that; null when nothing looks like a letter
 */
const findLetters = (pixels, width, height, sign) => {
    const values = new Uint8Array(width * height);
    for (let i = 0; i < values.length; i++) {
        const [r, g, b] = [pixels[4 * i], pixels[(4 * i) + 1], pixels[(4 * i) + 2]];
        // Light letters turn dark here, so that the rest is the same for both.
        values[i] = sign > 0 ? Math.min(r, g, b) : 255 - ((r + g + b) / 3);
    }
    const {label, parts} = patches(outstanding(values, width, height, 1), values, width, height);
    const tall = p => p.y1 + 1 - p.y0;
    const wide = p => p.x1 + 1 - p.x0;
    const likely = parts.filter(p => p.x0 > 0 && p.y0 > 0 && p.x1 < width - 1 && p.y1 < height - 1 &&
        tall(p) >= MIN_TALL * height && tall(p) <= MAX_TALL * height && wide(p) <= MAX_WIDE * width &&
        p.dots >= 0.08 * tall(p) * wide(p));
    if (!likely.length || likely.length > MAX_PARTS) {
        return null;
    }
    // Ink is much darker than the table next to a white sheet, and that table goes around the letters.
    const ink = Math.min(...likely.map(p => p.value));
    const paper = Uint8Array.from(values).sort()[Math.floor(0.95 * values.length)];
    const dark = likely.filter(p => p.value < ink + (0.4 * (paper - ink)));
    const letters = dark.filter(p => !dark.some(q => holds(p, q)));
    const keep = new Uint8Array(parts.length + 1);
    letters.forEach(p => {
        keep[p.id] = 1;
    });
    const dots = new Uint8ClampedArray(4 * width * height).fill(255);
    for (let i = 0; i < label.length; i++) {
        if (keep[label[i]]) {
            dots[4 * i] = 0;
            dots[(4 * i) + 1] = 0;
            dots[(4 * i) + 2] = 0;
        }
    }
    const heights = letters.map(tall).sort((a, b) => a - b);
    const middle = heights[Math.floor(heights.length / 2)];
    const pad = Math.round(0.6 * middle);
    const x = Math.max(0, Math.min(...letters.map(p => p.x0)) - pad);
    const y = Math.max(0, Math.min(...letters.map(p => p.y0)) - pad);
    return {
        dots,
        box: {
            x,
            y,
            w: Math.min(width, Math.max(...letters.map(p => p.x1)) + pad) - x,
            h: Math.min(height, Math.max(...letters.map(p => p.y1)) + pad) - y
        },
        zoom: Math.min(2, TALL / middle)
    };
};

export {findLetters};
