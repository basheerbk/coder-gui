import fs from 'fs';
import path from 'path';

import {colourOf, findColour} from '../../../src/lib/vision/colour';
import {findLetters} from '../../../src/lib/vision/letters';
import {BODY_FEATURES, HAND_FEATURES, bodyFeatures, handFeatures, otherHand} from '../../../src/lib/vision/points';
import {findShape} from '../../../src/lib/vision/shape';
import {findWord, sameWord} from '../../../src/lib/vision/words';

const W = 200;
const H = 150;
const COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
const SHAPES = ['circle', 'triangle', 'square', 'rectangle'];

// The same "random" grain in every run.
const grain = () => {
    let s = 5;
    return () => {
        s = ((s * 16807) % 2147483647);
        return (s / 2147483647) - 0.5;
    };
};

/** A picture from (x, y) => [r, g, b], with a little grain and a shadow to one side. */
const paint = (dot, noise = 10) => {
    const rnd = grain();
    const out = new Uint8ClampedArray(4 * W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const shade = 1 - ((0.25 * x) / W);
            const n = noise * rnd();
            const colour = dot(x, y);
            for (let c = 0; c < 3; c++) {
                out[(4 * ((y * W) + x)) + c] = (shade * colour[c]) + n;
            }
            out[(4 * ((y * W) + x)) + 3] = 255;
        }
    }
    return out;
};

const inside = {
    circle: r => (x, y) => Math.hypot(x, y) < r,
    square: r => (x, y) => Math.abs(x) < r && Math.abs(y) < r,
    rectangle: r => (x, y) => Math.abs(x) < 1.5 * r && Math.abs(y) < r,
    triangle: r => (x, y) => y < 0.6 * r && y > (1.75 * Math.abs(x)) - r,
    // None of the four.
    cross: r => (x, y) => (Math.abs(x) < r / 3 && Math.abs(y) < r) || (Math.abs(y) < r / 3 && Math.abs(x) < r),
    corner: r => (x, y) => Math.abs(x) < r && Math.abs(y) < r && (x < 6 - r || y > r - 6)
};

const PAPER = [225, 222, 214];
const scene = (kind, {r = 32, cx = 90, cy = 76, deg = 0, ink = [40, 40, 50], paper = PAPER, line = false, noise} = {}) => {
    const [full, hole] = [inside[kind](r), inside[kind](r - 6)];
    const [cos, sin] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    return paint((x, y) => {
        const u = ((x - cx) * cos) + ((y - cy) * sin);
        const v = ((y - cy) * cos) - ((x - cx) * sin);
        return full(u, v) && !(line && hole(u, v)) ? ink : paper;
    }, noise);
};

describe('the camera finds colours', () => {
    test('strong colours have a name, and pale or dark ones have none', () => {
        expect([
            [200, 30, 40], [240, 130, 20], [235, 210, 40], [40, 150, 70], [30, 90, 200], [130, 60, 190], [235, 70, 150]
        ].map(c => colourOf(...c))).toEqual(COLOURS);
        // White paper, grey, black, wood, and skin from light to dark.
        [[240, 238, 230], [128, 128, 128], [20, 20, 22], [138, 106, 74], [236, 188, 160], [198, 134, 100], [110, 70, 50]]
            .forEach(c => expect(colourOf(...c)).toBeNull());
    });

    test('the biggest patch of a wanted colour wins, and it says where', () => {
        const picture = paint((x, y) => {
            if (x > 20 && x < 50 && y > 30 && y < 60) {
                return [200, 30, 40];
            }
            return x > 110 && x < 170 && y > 50 && y < 110 ? [30, 90, 200] : PAPER;
        });
        const all = findColour(picture, W, H, COLOURS);
        expect(all.id).toBe('blue');
        expect(all.box.x + (all.box.w / 2)).toBeCloseTo(0.7, 1);
        expect(findColour(picture, W, H, ['red', 'green']).id).toBe('red');
        expect(findColour(picture, W, H, ['green'])).toBeNull();
    });

    test('a few coloured dots are not a colour', () => {
        const picture = paint((x, y) => (x > 60 && x < 70 && y > 60 && y < 70 ? [200, 30, 40] : PAPER));
        expect(findColour(picture, W, H, COLOURS)).toBeNull();
    });
});

describe('the camera finds shapes', () => {
    const seen = (kind, how) => {
        const found = findShape(scene(kind, how), W, H, SHAPES);
        return found && found.id;
    };

    SHAPES.forEach(kind => {
        test(`${kind}: filled or drawn, small or big, turned, on paper or on a dark table`, () => {
            const ways = [];
            [18, 26, 34].forEach(r => [0, 20, 45].forEach(deg => {
                ways.push({r, deg}, {r, deg, line: true}, {r, deg, ink: [200, 40, 40]});
                ways.push({r, deg, ink: [235, 225, 90], paper: [50, 45, 60]});
            }));
            expect(ways.map(how => ({how, is: seen(kind, how)})).filter(w => w.is !== kind)).toEqual([]);
        });
    });

    test('a cross, a corner and an empty sheet are no shape', () => {
        ['cross', 'corner'].forEach(kind => [0, 20, 45].forEach(deg => expect(seen(kind, {r: 36, deg})).toBeNull()));
        expect(findShape(paint(() => PAPER, 20), W, H, SHAPES)).toBeNull();
    });

    test('a drawing counts, not the sheet of paper it is on', () => {
        ['circle', 'triangle'].forEach(kind => {
            const sheet = paint((x, y) => {
                if (Math.abs(x - 100) > 55 || Math.abs(y - 75) > 50) {
                    return [120, 100, 85];
                }
                return inside[kind](30)(x - 100, y - 75) && !inside[kind](25)(x - 100, y - 75) ? [30, 30, 60] : [245, 245, 240];
            });
            expect(findShape(sheet, W, H, SHAPES).id).toBe(kind);
            expect(findShape(sheet, W, H, ['square', 'rectangle'])).toBeNull();
        });
    });

    test('only wanted shapes count, and it says where', () => {
        const picture = scene('circle', {cx: 50, cy: 40, r: 24});
        expect(findShape(picture, W, H, ['square'])).toBeNull();
        const {box} = findShape(picture, W, H, ['circle', 'square']);
        expect(box.x + (box.w / 2)).toBeCloseTo(0.25, 1);
        expect(box.y + (box.h / 2)).toBeCloseTo(0.27, 1);
    });
});

describe('the camera compares hands and bodies', () => {
    const hand = Array.from({length: 21}, (_, i) => ({x: 0.4 + (0.03 * (i % 5)), y: 0.7 - (0.02 * i)}));

    test('a hand gives the same numbers near and far, left and right in the picture', () => {
        const near = handFeatures(hand, 4 / 3);
        const far = handFeatures(hand.map(p => ({x: 0.1 + (p.x / 2), y: 0.05 + (p.y / 2)})), 4 / 3);
        expect(near).toHaveLength(HAND_FEATURES);
        near.forEach((v, i) => expect(far[i]).toBeCloseTo(v, 5));
        expect(handFeatures(hand.map(p => ({x: 1 - p.x, y: p.y})), 4 / 3).map(v => v.toFixed(5)))
            .toEqual(otherHand(near).map(v => v.toFixed(5)));
    });

    test('a part of the body that is out of the picture is left out', () => {
        const body = Array.from({length: 33}, (_, i) => ({x: 0.5 + (0.01 * (i % 7)), y: 0.2 + (0.02 * i), visibility: i > 22 ? 0 : 1}));
        const f = bodyFeatures(body, 4 / 3);
        expect(f).toHaveLength(BODY_FEATURES);
        expect(f.slice(14).every(v => v === 0)).toBe(true);
        expect(f.slice(0, 14).some(v => v !== 0)).toBe(true);
    });
});

test('the live server refuses .gz files, so none of the camera\u2019s files is called that', () => {
    ['1', 'text-1'].forEach(folder => {
        const files = fs.readdirSync(path.join(__dirname, '../../../static/vision', folder));
        expect(files).toContain('start.js');
        expect(files.filter(f => /\.gz$/.test(f))).toEqual([]);
    });
});

describe('the camera cleans up before it reads', () => {
    // An L and an I on a sheet of paper that lies on a table.
    const letter = (x, y) => y > 55 && y < 95 && ((x > 70 && x < 78) || (x > 70 && x < 92 && y > 87) || (x > 104 && x < 112));
    const page = (ink, sheet, table) => paint((x, y) => (letter(x, y) ? ink : (x > 40 && x < 150 && y > 30 && y < 120 ? sheet : table)));

    test('only the letters are left, whether they are dark or light', () => {
        [[1, page([30, 30, 40], [250, 250, 245], [200, 190, 175])], [-1, page([250, 250, 250], [170, 30, 40], [90, 80, 70])]].forEach(([sign, picture]) => {
            const {dots, box, zoom} = findLetters(picture, W, H, sign);
            let black = 0;
            for (let i = 0; i < W * H; i++) {
                if (dots[4 * i] === 0) {
                    black++;
                    expect(letter(i % W, Math.floor(i / W))).toBe(true);
                }
            }
            expect(black).toBeGreaterThan(600);
            expect(box.x).toBeGreaterThan(40);
            expect(box.x + box.w).toBeLessThan(150);
            expect(zoom).toBeGreaterThan(1);
        });
    });

    test('an empty table has no letters', () => {
        expect(findLetters(paint(() => PAPER, 20), W, H, 1)).toBeNull();
    });
});

describe('the camera reads words', () => {
    const word = (text, x = 0.1, h = 0.1, sure = 90) => ({text, sure, box: {x, y: 0.4, w: 0.2, h}});
    const wanted = [{id: 'a', name: 'STOP'}, {id: 'b', name: 'Light on'}];

    test('upper and lower case are the same, and one word can be several', () => {
        expect(findWord([word('stop.')], wanted).id).toBe('a');
        const two = findWord([word('LIGHT', 0.1), word('ON', 0.4)], wanted);
        expect(two.id).toBe('b');
        expect(two.box.w).toBeCloseTo(0.5, 5);
    });

    test('a long word may have one wrong letter, a short one may not', () => {
        expect(sameWord('HELL0', 'HELLO')).toBe(true);
        expect(sameWord('HELO', 'HELLO')).toBe(true);
        expect(sameWord('HELPS', 'HELLO')).toBe(false);
        expect(sameWord('SHOP', 'STOP')).toBe(false);
        expect(findWord([word('SHOP')], wanted)).toBeNull();
    });

    test('a guess does not count, and the biggest word wins', () => {
        expect(findWord([word('STOP', 0.1, 0.1, 30)], wanted)).toBeNull();
        expect(findWord([word('STOP', 0.1, 0.1), word('LIGHT', 0.3, 0.3), word('ON', 0.6, 0.3)], wanted).id).toBe('b');
    });
});
