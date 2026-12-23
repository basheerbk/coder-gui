import {jackRecord} from './jack-layout.js';

/*
 * TinkerBit ESP32-S3 layout, in the drawing units of jack-layout.js and also without three.js.
 *
 * Measured in millimetres from the board's 3D picture (2026-12-23), corrected for the camera's tilt.
 * The pins of the chip module, 1.27 mm apart, give the scale. Good to about 0.3 mm. Nothing else holds a
 * position: to correct one, change it here and run node module-test/tools/export-studio-art.mjs.
 */

/** Drawing units per millimetre. */
const MM = 8.5;
const mm = n => Math.round(n * MM);

const S3 = {w: mm(63.6), h: mm(96), r: mm(3)};

/** The solder mask's blue, a little lighter than the real one so it stands out on the dark theme. */
const COLORS = {pcb: '#22377f', edge: '#101b42', edgeLight: '#3f59ab', trace: '#3d56a6', traceLight: '#6f88d4'};

/** The middle of each row of jacks, from the chip's end down. */
const ROWS = [13.7, 30.8, 47.7, 64.8, 81.6];
/** Every jack is as wide as the modules' sockets. Its mouth sticks out a little so the cable meets it. */
const JACK = {deep: 114, across: 99, out: 4};
const jack = (id, row, desc) => ({id, desc, y: mm(ROWS[row]) - (JACK.across / 2), w: JACK.deep, d: JACK.across});
const west = (...def) => ({...jack(...def), open: 'W', x: -JACK.out});
const east = (...def) => ({...jack(...def), open: 'E', x: S3.w + JACK.out - JACK.deep});

/** Jack ids are the names printed on the board, and the studio's port ids. */
const PORT_DEFS = [
    west('I2C1', 0, 'I²C bus port'),
    west('I2C2', 1, 'Second I²C bus port'),
    west('A1', 2, 'Analog port'),
    west('A2', 3, 'Analog port'),
    west('MIC', 4, 'Digital microphone port (I²S)'),
    east('D1', 0, 'Digital port'),
    east('D2', 1, 'Digital port'),
    east('D3', 2, 'Digital port'),
    east('MD', 3, 'Motor driver port'),
    east('AMP', 4, 'Speaker port (I²S)')
];

/** ESP32-S3-WROOM-1 (black PCB under the shield can) with its antenna at the board's edge. */
const S3_MODULE = {x: mm(22.7), y: 0, w: 154, d: 215, h: 22, can: {x: 9, y: 54, w: 136, d: 152}};
const pins = (n, first) => Array.from({length: n}, (_, i) => Math.round((first + (i * 1.27)) * MM * 10) / 10);
const SIDE_PINS = pins(14, 7.4);
const BOTTOM_PINS = pins(12, 2.05);

const lines = list => list.map(line => line.map(([x, y]) => [mm(x), mm(y)]));
const LEFT = 22.7;
const RIGHT = 40.8;
const BOTTOM = 25.3;

/**
 * Copper from each jack to the chip, one line for each signal wire. It runs to the nearest edge of the
 * chip module without crossing other jacks' copper; on the real board many wires go on underneath, to a pin on
 * another side.
 */
const TRACES = {
    I2C1: lines([
        [[12, 9.2], [LEFT, 9.2]],
        [[12, 10.9], [LEFT, 10.9]]
    ]),
    I2C2: lines([
        [[12, 34.7], [18.9, 34.7], [18.9, 13.5], [LEFT, 13.5]],
        [[12, 36.3], [19.7, 36.3], [19.7, 15.2], [LEFT, 15.2]]
    ]),
    A1: lines([[[12, 49.6], [20.5, 49.6], [20.5, 16.9], [LEFT, 16.9]]]),
    A2: lines([[[12, 67], [21.3, 67], [21.3, 18.6], [LEFT, 18.6]]]),
    MIC: lines([
        [[12, 84.5], [22.9, 84.5], [22.9, BOTTOM]],
        [[12, 85.5], [23.6, 85.5], [23.6, BOTTOM]],
        [[12, 86.5], [24.3, 86.5], [24.3, BOTTOM]]
    ]),
    D1: lines([
        [[51.6, 9.2], [RIGHT, 9.2]],
        [[51.6, 10.9], [RIGHT, 10.9]]
    ]),
    D2: lines([
        [[51.6, 32.9], [45, 32.9], [45, 12.6], [RIGHT, 12.6]],
        [[51.6, 34.6], [44.55, 34.6], [44.55, 13.9], [RIGHT, 13.9]]
    ]),
    D3: lines([
        [[51.6, 49.4], [44.1, 49.4], [44.1, 15.2], [RIGHT, 15.2]],
        [[51.6, 51.1], [43.65, 51.1], [43.65, 16.5], [RIGHT, 16.5]]
    ]),
    MD: lines([
        [[51.6, 67.3], [43.2, 67.3], [43.2, 17.8], [RIGHT, 17.8]],
        [[51.6, 68.3], [42.75, 68.3], [42.75, 19.1], [RIGHT, 19.1]],
        [[51.6, 69.3], [42.3, 69.3], [42.3, 20.4], [RIGHT, 20.4]],
        [[51.6, 70.2], [41.85, 70.2], [41.85, 21.7], [RIGHT, 21.7]]
    ]),
    AMP: lines([
        [[51.6, 84.5], [40.5, 84.5], [40.5, BOTTOM]],
        [[51.6, 85.5], [39.8, 85.5], [39.8, BOTTOM]],
        [[51.6, 86.5], [39.1, 86.5], [39.1, BOTTOM]]
    ])
};

/** USB power to its diode, U7. */
const POWER = lines([[[29.2, 88.9], [29.2, 87.3], [25.5, 87.3], [25.5, 85.9]]]);

const place = (kind, o, x, list) => list.map(([ref, y]) => [ref, kind, mm(x), mm(y), o]);
const row = (kind, o, y, list) => list.map(([ref, x]) => [ref, kind, mm(x), mm(y), o]);

/** [ref, kind, x, y, lying h or v]: R and C, D (small diodes at the jacks) and S (the big ones at USB). */
const PASSIVES = [
    ...place('R', 'h', 16.7, [['R13', 9.2], ['R14', 10.9], ['R9', 16.6], ['R10', 18.3]]),
    ...place('D', 'h', 16.7, [['D8', 12.7], ['D7', 14.7]]),
    ...place('R', 'h', 17, [['R11', 27.3], ['R12', 29.2], ['R16', 34.7], ['R15', 36.3]]),
    ...place('D', 'h', 17, [['D9', 31], ['D10', 32.9]]),
    ...place('R', 'h', 16.5, [['R32', 46.6], ['R29', 48.5], ['R30', 64], ['R31', 65.9]]),
    ...place('C', 'h', 17.1, [['C4', 50.7], ['C5', 68.1]]),
    ...place('R', 'h', 46.6, [['R17', 25.8], ['R18', 27.5], ['R24', 32.9], ['R23', 34.6]]),
    ...place('D', 'h', 46.4, [['D11', 29.3], ['D12', 31.1]]),
    ...place('R', 'h', 46.6, [['R19', 42.5], ['R20', 44.2], ['R25', 49.4], ['R26', 51.1]]),
    ...place('D', 'h', 46.5, [['D14', 46], ['D13', 47.7]]),
    ...place('R', 'h', 46.6, [['R21', 58.5], ['R22', 60.3], ['R27', 65.7], ['R28', 67.4]]),
    ...place('D', 'h', 46.4, [['D15', 62.2], ['D16', 64]]),
    ...row('R', 'v', 39.2, [['R3', 26.7], ['R7', 30], ['R6', 33.5], ['R5', 37.1]]),
    ...place('R', 'h', 27.6, [['R4', 67], ['R1', 68.5], ['R2', 70]]),
    ...place('C', 'h', 35, [['C2', 67.2], ['C3', 69.4], ['C1', 71.5]]),
    ...row('R', 'h', 78.3, [['R33', 27], ['R34', 30.1], ['R35', 33.7], ['R36', 36.8]]),
    ...row('S', 'v', 83.5, [['U7', 25.5], ['D6', 29.7], ['D4', 33.5], ['D5', 37.2]])
];

/** U1, the 3.3 V regulator (SOT-223): its body's corner. The tab points at the chip. */
const REGULATOR = {x: mm(31.8) - 28, y: mm(57.9) - 15, w: 56, d: 30, h: 14};
const USB = {x: mm(31.8) - 38, y: mm(89.4)};
/** The middle of the two push buttons. */
const BOOT = {x: mm(21.2), y: mm(91.7)};
const RESET = {x: mm(42.8), y: mm(91.7)};

/** `part` LEDs light up while the studio port they belong to is used. */
const LEDS = [
    {ref: '5V', x: mm(26.7), y: mm(34.3), color: '#ff2828', mode: 'power'},
    {ref: '3.3V', x: mm(30), y: mm(34.3), color: '#28dc6e', mode: 'power'},
    {ref: 'NET', x: mm(33.5), y: mm(34.3), color: '#28dc6e', mode: 'off'},
    {ref: 'USR', x: mm(37.1), y: mm(34.3), color: '#288cff', mode: 'part', port: 'USR'}
];
/** Screw holes [x, y, radius]: one in the middle, two at the USB end. */
const HOLES = [[31.8, 48.1], [4.6, 91.8], [59, 91.8]].map(([x, y]) => [mm(x), mm(y), 13]);

/** What else is printed on the board: [text, x, y, size, turned]. */
const PRINT = [
    ['Tinkerbit.io', mm(16.5), mm(1.9), 15],
    ['VERSION V.1.0', mm(46.8), mm(6.1), 9],
    ['INPUTS', mm(11.2), mm(90.3), 18],
    ['OUTPUTS', mm(51.6), mm(90.3), 18],
    ['BOOT', mm(18.4), mm(91.7), 13, -90],
    ['RESET', mm(45.5), mm(91.7), 13, -90]
];

/**
 * Parts on the board that a project can use, by studio port id. cardX: where the part's card hangs
 * below the board.
 */
const SPOTS = {
    ONBOARD: {...S3_MODULE, cardX: mm(31.8)},
    BTN: {x: BOOT.x - 22, y: BOOT.y - 25, w: 44, d: 50, h: 13, cardX: mm(31.8) - 330},
    USR: {x: LEDS[3].x - 20, y: LEDS[3].y - 20, w: 40, d: 40, h: 5, cardX: mm(31.8) + 330}
};

const S3_JACKS = PORT_DEFS.map(jackRecord);

export {
    BOOT,
    BOTTOM_PINS,
    COLORS,
    HOLES,
    LEDS,
    PASSIVES,
    PORT_DEFS,
    POWER,
    PRINT,
    REGULATOR,
    RESET,
    S3,
    S3_JACKS,
    S3_MODULE,
    SIDE_PINS,
    SPOTS,
    TRACES,
    USB
};
