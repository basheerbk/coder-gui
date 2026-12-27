/**
 * Finds the biggest patch of a strong colour. Pale and dark tones are nobody's colour: walls, wood and skin would
 * otherwise be orange all the time.
 */
const MIN_PART = 0.012;

/** @returns {string|null} the colour's id, for red, green and blue from 0 to 255 */
const colourOf = (r, g, b) => {
    const top = Math.max(r, g, b);
    const low = Math.min(r, g, b);
    const range = top - low;
    if (top < 50 || !range) {
        return null;
    }
    const strong = range / top;
    const bright = top / 255;
    let hue;
    if (top === r) {
        hue = (60 * ((g - b) / range) + 360) % 360;
    } else if (top === g) {
        hue = (60 * ((b - r) / range)) + 120;
    } else {
        hue = (60 * ((r - g) / range)) + 240;
    }
    if (hue >= 345 || hue < 12) {
        return strong >= (hue >= 5 && hue < 12 ? 0.65 : 0.52) ? 'red' : null;
    }
    if (hue < 40) {
        return strong >= 0.72 && bright >= 0.6 ? 'orange' : null;
    }
    if (hue < 68) {
        return strong >= 0.5 && bright >= 0.5 ? 'yellow' : null;
    }
    if (hue < 168) {
        return strong >= 0.35 ? 'green' : null;
    }
    if (hue < 255) {
        return strong >= 0.45 ? 'blue' : null;
    }
    if (hue < 300) {
        return strong >= 0.32 ? 'purple' : null;
    }
    return strong >= 0.35 && bright >= 0.5 ? 'pink' : null;
};

/**
 * @param {Uint8ClampedArray} pixels r, g, b, a for each dot
 * @param {number} width dots in a row
 * @param {number} height rows
 * @param {Array<string>} wanted colour ids to look for
 * @returns {{id: string, box: {x, y, w, h}}|null} the biggest patch; the box is in parts of the picture (0-1)
 */
const findColour = (pixels, width, height, wanted) => {
    const n = width * height;
    const label = new Int8Array(n);
    for (let i = 0; i < n; i++) {
        const id = colourOf(pixels[4 * i], pixels[(4 * i) + 1], pixels[(4 * i) + 2]);
        label[i] = id ? wanted.indexOf(id) + 1 : 0;
    }
    let best = null;
    const queue = new Int32Array(n);
    for (let start = 0; start < n; start++) {
        const mine = label[start];
        if (!mine) {
            continue;
        }
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        label[start] = 0;
        let left = width;
        let right = 0;
        let up = height;
        let down = 0;
        const visit = i => {
            if (label[i] === mine) {
                label[i] = 0;
                queue[tail++] = i;
            }
        };
        while (head < tail) {
            const i = queue[head++];
            const x = i % width;
            const y = (i - x) / width;
            left = Math.min(left, x);
            right = Math.max(right, x);
            up = Math.min(up, y);
            down = Math.max(down, y);
            if (x > 0) {
                visit(i - 1);
            }
            if (x < width - 1) {
                visit(i + 1);
            }
            if (y > 0) {
                visit(i - width);
            }
            if (y < height - 1) {
                visit(i + width);
            }
        }
        if (tail >= MIN_PART * n && (!best || tail > best.size)) {
            best = {
                id: wanted[mine - 1],
                size: tail,
                box: {x: left / width, y: up / height, w: (right + 1 - left) / width, h: (down + 1 - up) / height}
            };
        }
    }
    return best ? {id: best.id, box: best.box} : null;
};

export {colourOf, findColour};
