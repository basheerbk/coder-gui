/**
 * The points MediaPipe finds on a hand or a body, as numbers the AI can compare: where the points are to each other. How
 * far away someone is, and where in the picture, does not count.
 */
const HAND_FEATURES = 42;

// Nose, shoulders, elbows, wrists, hips, knees, ankles (MediaPipe's numbers).
const BODY_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const BODY_FEATURES = 2 * BODY_POINTS.length;

const HAND_LINES = [
    [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]
];
const BODY_LINES = [
    [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]
];

/**
 * @param {Array<{x: number, y: number}>} points 21 points in parts of the picture (0-1)
 * @param {number} ratio width / height of the picture
 * @returns {Array<number>} 42 numbers around 0
 */
const handFeatures = (points, ratio) => {
    const at = points.map(p => [p.x * ratio, p.y]);
    const mx = at.reduce((sum, p) => sum + p[0], 0) / at.length;
    const my = at.reduce((sum, p) => sum + p[1], 0) / at.length;
    const size = Math.sqrt(at.reduce((sum, p) => sum + ((p[0] - mx) * (p[0] - mx)) + ((p[1] - my) * (p[1] - my)), 0) / at.length) || 1;
    return at.reduce((all, p) => all.concat((p[0] - mx) / size, (p[1] - my) / size), []);
};

/** The same sign made with the other hand. */
const otherHand = f => f.map((v, i) => (i % 2 ? v : -v));

const seenPart = p => (typeof p.visibility === 'number' ? Math.max(0, Math.min(1, p.visibility)) : 1);

/**
 * @param {Array<{x: number, y: number, visibility: number}>} points MediaPipe's 33 points
 * @param {number} ratio width / height of the picture
 * @returns {Array<number>} 26 numbers; a part that is out of the picture is 0, 0
 */
const bodyFeatures = (points, ratio) => {
    const [nose, left, right] = [points[0], points[11], points[12]];
    const mx = (left.x + right.x) / 2;
    const my = (left.y + right.y) / 2;
    // From the side the shoulders come together, but the head stays as far away.
    const size = Math.max(
        Math.hypot((left.x - right.x) * ratio, left.y - right.y),
        1.5 * Math.hypot((nose.x - mx) * ratio, nose.y - my),
        0.02
    );
    return BODY_POINTS.reduce((all, i) => {
        const part = seenPart(points[i]);
        return all.concat((part * (points[i].x - mx) * ratio) / size, (part * (points[i].y - my)) / size);
    }, []);
};

/** The box around the points, in parts of the picture. */
const boxAround = points => {
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return {x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y};
};

export {
    BODY_FEATURES, BODY_LINES, BODY_POINTS, HAND_FEATURES, HAND_LINES, bodyFeatures, boxAround, handFeatures, otherHand, seenPart
};
