/**
 * One camera picture as 64 numbers: 52 about shapes (MediaPipe's 1024, squeezed) and 12 about colours, which the shapes
 * alone mix up. Examples in saved projects are made of these, so the same picture must always give the same numbers.
 */
const SHAPES = 52;
const COLOURS = 12;
const PICTURE_FEATURES = SHAPES + COLOURS;
const EMBEDDING = 1024;
// How much colours count next to shapes.
const COLOUR_WEIGHT = 2;
// Greyer than this says nothing about the colour.
const GREY = 24;

// The same "random" numbers on every computer (mulberry32).
const steadyRandom = seed => {
    let s = seed;
    return () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

// Each of the 1024 numbers is added to one of the 52, or taken off it.
const PLAN = (() => {
    const random = steadyRandom(7);
    return Array.from({length: EMBEDDING}, () => ({
        at: Math.floor(random() * SHAPES),
        sign: random() < 0.5 ? -1 : 1
    }));
})();

/**
 * @param {Array<number>} embedding MediaPipe's 1024 numbers
 * @returns {Array<number>} 52 numbers, length 1 together
 */
const squeeze = embedding => {
    const out = new Array(SHAPES).fill(0);
    PLAN.forEach(({at, sign}, i) => {
        out[at] += sign * (embedding[i] || 0);
    });
    const size = Math.sqrt(out.reduce((sum, v) => sum + (v * v), 0)) || 1;
    return out.map(v => v / size);
};

/**
 * How much of each of 12 colours is in the picture, from red round to red.
 * @param {Uint8ClampedArray} pixels red, green, blue, alpha of every dot
 * @returns {Array<number>} 12 numbers from 0 to 1
 */
const colours = pixels => {
    const out = new Array(COLOURS).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const most = Math.max(r, g, b);
        const spread = most - Math.min(r, g, b);
        if (spread >= GREY) {
            let hue;
            if (most === r) {
                hue = (((g - b) / spread) + 6) % 6;
            } else if (most === g) {
                hue = ((b - r) / spread) + 2;
            } else {
                hue = ((r - g) / spread) + 4;
            }
            hue *= COLOURS / 6;
            const at = Math.floor(hue);
            const part = hue - at;
            out[at % COLOURS] += (spread / 255) * (1 - part);
            out[(at + 1) % COLOURS] += (spread / 255) * part;
        }
    }
    const dots = pixels.length / 4 || 1;
    return out.map(v => Math.sqrt(v / dots));
};

const pictureFeatures = (embedding, pixels) =>
    squeeze(embedding).concat(colours(pixels).map(v => v * COLOUR_WEIGHT));

export {EMBEDDING, PICTURE_FEATURES, colours, pictureFeatures, squeeze};
