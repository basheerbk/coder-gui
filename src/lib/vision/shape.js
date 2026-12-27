/**
 * Finds a circle, triangle, square or rectangle that stands out from what is around it: drawn, printed or cut out. Only
 * the outline counts, so a shape may be filled or just a line.
 */
const MIN_SIDE = 0.1;
const MAX_PART = 0.7;
// How much darker (or lighter) than its surroundings a dot has to be.
const STANDS_OUT = 22;

/** Is each dot darker (sign 1) or lighter (sign -1) than the average around it? */
const outstanding = (values, width, height, sign) => {
    const sums = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) {
            row += values[(y * width) + x];
            sums[((y + 1) * (width + 1)) + x + 1] = sums[(y * (width + 1)) + x + 1] + row;
        }
    }
    const reach = Math.round(width / 7);
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        const y0 = Math.max(0, y - reach);
        const y1 = Math.min(height, y + reach + 1);
        for (let x = 0; x < width; x++) {
            const x0 = Math.max(0, x - reach);
            const x1 = Math.min(width, x + reach + 1);
            const sum = sums[(y1 * (width + 1)) + x1] - sums[(y0 * (width + 1)) + x1] -
                sums[(y1 * (width + 1)) + x0] + sums[(y0 * (width + 1)) + x0];
            const mean = sum / ((y1 - y0) * (x1 - x0));
            out[(y * width) + x] = sign * (mean - values[(y * width) + x]) > STANDS_OUT ? 1 : 0;
        }
    }
    return out;
};

/** The points around a set of points, like a rubber band (monotone chain). */
const hullOf = points => {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (o, a, b) => ((a[0] - o[0]) * (b[1] - o[1])) - ((a[1] - o[1]) * (b[0] - o[0]));
    const half = list => {
        const out = [];
        list.forEach(p => {
            while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) {
                out.pop();
            }
            out.push(p);
        });
        out.pop();
        return out;
    };
    return half(sorted).concat(half(sorted.reverse()));
};

const areaOf = poly => Math.abs(poly.reduce((sum, p, i) => {
    const q = poly[(i + 1) % poly.length];
    return sum + ((p[0] * q[1]) - (q[0] * p[1]));
}, 0)) / 2;

/** The smallest rectangle around the hull, at any angle. */
const rectAround = hull => {
    let best = null;
    hull.forEach((p, i) => {
        const q = hull[(i + 1) % hull.length];
        const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (!length) {
            return;
        }
        const ux = (q[0] - p[0]) / length;
        const uy = (q[1] - p[1]) / length;
        let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
        hull.forEach(([x, y]) => {
            const a = (x * ux) + (y * uy);
            const b = (y * ux) - (x * uy);
            a0 = Math.min(a0, a);
            a1 = Math.max(a1, a);
            b0 = Math.min(b0, b);
            b1 = Math.max(b1, b);
        });
        const w = a1 - a0;
        const h = b1 - b0;
        if (!best || w * h < best.area) {
            best = {area: w * h, long: Math.max(w, h), short: Math.min(w, h), ux, uy, a: (a0 + a1) / 2, b: (b0 + b1) / 2, w, h};
        }
    });
    return best;
};

/** The biggest triangle between points of the hull. */
const triangleIn = hull => {
    let best = 0;
    for (let i = 0; i < hull.length; i++) {
        for (let j = i + 1; j < hull.length; j++) {
            for (let k = j + 1; k < hull.length; k++) {
                best = Math.max(best, areaOf([hull[i], hull[j], hull[k]]));
            }
        }
    }
    return best;
};

/** How far the hull is from an ellipse that fills the rectangle around it: 0 for a perfect one. */
const offRound = (hull, rect) => {
    const off = hull.map(([x, y]) => {
        const a = ((x * rect.ux) + (y * rect.uy) - rect.a) / (rect.w / 2);
        const b = ((y * rect.ux) - (x * rect.uy) - rect.b) / (rect.h / 2);
        return Math.abs(Math.hypot(a, b) - 1);
    });
    return off.reduce((sum, v) => sum + v, 0) / off.length;
};

/** @returns {string|null} circle | triangle | square | rectangle, for the points around a shape */
const nameOf = hull => {
    const area = areaOf(hull);
    const rect = rectAround(hull);
    if (!rect || !rect.short || rect.long > 5 * rect.short) {
        return null;
    }
    const fills = area / rect.area;
    // At most 40 points keep the triangle search short.
    const few = hull.filter((p, i) => i % Math.ceil(hull.length / 40) === 0);
    if (fills < 0.68 && triangleIn(few) / area > 0.84) {
        return 'triangle';
    }
    if (fills >= 0.86) {
        return rect.long < 1.32 * rect.short ? 'square' : 'rectangle';
    }
    // The steps between dots make a small circle a little rough.
    if (rect.long < 1.4 * rect.short && fills > 0.72 && fills < 0.86 && offRound(hull, rect) < 0.03 + (1.1 / rect.short)) {
        return 'circle';
    }
    return null;
};

/** Is there a real edge around the hull? Next to a dark shape the paper looks bright too, but that fades out slowly. */
const hasEdge = (hull, values, width, height, sign) => {
    const cx = hull.reduce((sum, p) => sum + p[0], 0) / hull.length;
    const cy = hull.reduce((sum, p) => sum + p[1], 0) / hull.length;
    const valueAt = (p, by) => {
        const far = Math.hypot(p[0] - cx, p[1] - cy) || 1;
        const x = Math.round(cx + ((p[0] - cx) * (1 + (by / far))) - 0.5);
        const y = Math.round(cy + ((p[1] - cy) * (1 + (by / far))) - 0.5);
        return values[(Math.max(0, Math.min(height - 1, y)) * width) + Math.max(0, Math.min(width - 1, x))];
    };
    const steps = hull.map(p => sign * (valueAt(p, 3) - valueAt(p, -1.5))).sort((a, b) => a - b);
    return steps[Math.floor(steps.length / 2)] > STANDS_OUT;
};

/** One shape among the dots that stand out, starting at `start`; null when it has no clear outline. */
const readPatch = (mask, width, height, start, queue, values, sign) => {
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    mask[start] = 2;
    const rows = {};
    let [left, right, up, down] = [width, 0, height, 0];
    while (head < tail) {
        const i = queue[head++];
        const x = i % width;
        const y = (i - x) / width;
        left = Math.min(left, x);
        right = Math.max(right, x);
        up = Math.min(up, y);
        down = Math.max(down, y);
        const row = rows[y] || (rows[y] = [x, x]);
        row[0] = Math.min(row[0], x);
        row[1] = Math.max(row[1], x);
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[(ny * width) + nx] === 1) {
                    mask[(ny * width) + nx] = 2;
                    queue[tail++] = (ny * width) + nx;
                }
            }
        }
    }
    const w = right + 1 - left;
    const h = down + 1 - up;
    // Cut off by the edge of the picture, too small, or the whole view.
    if (left === 0 || up === 0 || right === width - 1 || down === height - 1 ||
        w < MIN_SIDE * height || h < MIN_SIDE * height || w * h > MAX_PART * width * height) {
        return null;
    }
    const edge = [];
    let inside = 0;
    Object.keys(rows).forEach(key => {
        const y = Number(key);
        const [x0, x1] = rows[key];
        inside += x1 + 1 - x0;
        edge.push([x0, y], [x1 + 1, y], [x0, y + 1], [x1 + 1, y + 1]);
    });
    const hull = hullOf(edge);
    // A shape with dents (a hand, a letter) is none of the four.
    if (inside < 0.9 * areaOf(hull)) {
        return null;
    }
    // An open line, such as a corner or a C, leaves its middle in the open: every column has to be closed too.
    const columns = {};
    for (let i = 0; i < tail; i++) {
        const x = queue[i] % width;
        const y = (queue[i] - x) / width;
        const column = columns[x] || (columns[x] = [y, y]);
        column[0] = Math.min(column[0], y);
        column[1] = Math.max(column[1], y);
    }
    const tall = Object.keys(columns).reduce((sum, x) => sum + columns[x][1] + 1 - columns[x][0], 0);
    if (tall < 0.9 * areaOf(hull)) {
        return null;
    }
    const id = hasEdge(hull, values, width, height, sign) ? nameOf(hull) : null;
    return id && {id, size: w * h, box: {x: left / width, y: up / height, w: w / width, h: h / height}};
};

const holds = (a, b) => a !== b && a.size > 1.5 * b.size && b.box.x >= a.box.x && b.box.y >= a.box.y &&
    b.box.x + b.box.w <= a.box.x + a.box.w && b.box.y + b.box.h <= a.box.y + a.box.h;

/**
 * @param {Uint8ClampedArray} pixels r, g, b, a for each dot
 * @param {number} width dots in a row
 * @param {number} height rows
 * @param {Array<string>} wanted circle | triangle | square | rectangle
 * @returns {{id: string, box: {x, y, w, h}}|null} the biggest one, but never the sheet of paper another one is drawn on;
 *   the box is in parts of the picture (0-1)
 */
const findShape = (pixels, width, height, wanted) => {
    const n = width * height;
    // A coloured shape is dark in one of its colours, and a bright one on a dark table light in one.
    const low = new Uint8Array(n);
    const top = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
        low[i] = Math.min(pixels[4 * i], pixels[(4 * i) + 1], pixels[(4 * i) + 2]);
        top[i] = Math.max(pixels[4 * i], pixels[(4 * i) + 1], pixels[(4 * i) + 2]);
    }
    const queue = new Int32Array(n);
    const all = [];
    [[low, 1], [top, -1]].forEach(([values, sign]) => {
        const mask = outstanding(values, width, height, sign);
        for (let i = 0; i < n; i++) {
            if (mask[i] === 1) {
                const found = readPatch(mask, width, height, i, queue, values, sign);
                if (found) {
                    all.push(found);
                }
            }
        }
    });
    const best = all.filter(a => wanted.indexOf(a.id) !== -1 && !all.some(b => holds(a, b)))
        .sort((a, b) => b.size - a.size)[0];
    return best ? {id: best.id, box: best.box} : null;
};

export {findShape, nameOf, outstanding};
