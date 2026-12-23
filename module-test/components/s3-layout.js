import {jackRecord} from './hub-layout.js';

/*
 * TinkerBit ESP32-S3 layout, in the same units as hub-layout.js and also without three.js.
 *
 * PROVISIONAL. The parts and their wires are the schematic's (Schematic_tinkerbit_2026-12-23.pdf),
 * but where they sit on the board is a guess: each jack is next to the chip pins it uses. Before
 * the S3 is released, correct this file from the PCB or a photo taken straight from above and run
 * node module-test/tools/export-studio-art.mjs. Nothing else holds a position.
 */
const S3 = {w: 600, h: 760};

const ROWS = [90, 225, 360, 495, 630];
const west = (id, row, desc) => ({id, open: 'W', x: -32, y: ROWS[row] - 62, w: 182, d: 124, desc});
const east = (id, row, desc) => ({id, open: 'E', x: S3.w - 150, y: ROWS[row] - 62, w: 182, d: 124, desc});

/** Jack ids are the names printed on the board, and the studio's port ids. */
const PORT_DEFS = [
    west('MIC', 0, 'Digital microphone port (I²S)'),
    west('AMP', 1, 'Speaker port (I²S)'),
    west('D1', 2, 'Digital port'),
    west('I2C1', 3, 'I²C bus port'),
    west('MD', 4, 'Motor driver port'),
    east('A1', 0, 'Analog port'),
    east('A2', 1, 'Analog port'),
    east('I2C2', 2, 'Second I²C bus port'),
    east('D3', 3, 'Digital port'),
    east('D2', 4, 'Digital port')
];

/** ESP32-S3-WROOM-1 (black PCB under the shield can) with its antenna at the board's edge. */
const S3_MODULE = {x: 223, y: 12, w: 154, d: 215, h: 22};
const SIDE_PINS = Array.from({length: 14}, (_, i) => 75 + (i * 10));
const BOTTOM_PINS = Array.from({length: 12}, (_, i) => 22 + (i * 10));

/** Signal traces from each jack to its GPIOs, in the order of the cable's pins. */
const TRACES = {
    MIC: [
        [[140, 80], [207, 80], [207, 117], [223, 117]],
        [[140, 90], [199, 90], [199, 127], [223, 127]],
        [[140, 100], [191, 100], [191, 137], [223, 137]]
    ],
    AMP: [
        [[140, 225], [173, 225], [173, 157], [223, 157]],
        [[140, 235], [181, 235], [181, 167], [223, 167]],
        [[140, 215], [165, 215], [165, 147], [223, 147]]
    ],
    D1: [
        [[140, 354], [189, 354], [189, 177], [223, 177]],
        [[140, 366], [197, 366], [197, 187], [223, 187]]
    ],
    I2C1: [
        [[140, 489], [205, 489], [205, 197], [223, 197]],
        [[140, 501], [265, 501], [265, 227]]
    ],
    MD: [
        [[140, 615], [275, 615], [275, 227]],
        [[140, 625], [285, 625], [285, 227]],
        [[140, 635], [295, 635], [295, 227]],
        [[140, 645], [305, 645], [305, 227]]
    ],
    A1: [[[460, 90], [393, 90], [393, 97], [377, 97]]],
    A2: [[[460, 225], [435, 225], [435, 107], [377, 107]]],
    I2C2: [
        [[460, 366], [419, 366], [419, 147], [377, 147]],
        [[460, 354], [427, 354], [427, 137], [377, 137]]
    ],
    D3: [
        [[460, 501], [403, 501], [403, 167], [377, 167]],
        [[460, 489], [411, 489], [411, 157], [377, 157]]
    ],
    D2: [
        [[460, 636], [315, 636], [315, 227]],
        [[460, 624], [325, 624], [325, 227]]
    ]
};

/** Traces that go on underneath: EN, USB D- and D+, BOOT, USR and NET. Each ends in a via. */
const STUBS = [
    [[223, 107], [214, 107]],
    [[223, 207], [212, 207], [212, 250]],
    [[223, 217], [219, 217], [219, 236]],
    [[377, 217], [388, 217], [388, 246]],
    [[335, 227], [335, 262]],
    [[345, 227], [345, 250]]
];
const POWER = [[284, 700], [284, 682], [236, 682]];

const PASSIVES = [
    ['C3', 'C', 232, 276, 'h'], ['C1', 'C', 232, 362, 'h'],
    ['R1', 'R', 364, 300, 'v'], ['C2', 'C', 386, 300, 'v'],
    ['R2', 'R', 364, 340, 'v'], ['R4', 'R', 386, 340, 'v'],
    ['R5', 'R', 346, 545, 'v'], ['R6', 'R', 430, 516, 'h'],
    ['U7', 'D', 226, 682, 'h'],
    ['R3', 'R', 372, 742, 'h'], ['R7', 'R', 410, 742, 'h']
];

/** U1, the 3.3 V regulator (SOT-223): its body's corner. */
const REGULATOR = {x: 215, y: 305, w: 34, d: 28, h: 11};
const USB = {x: 272, y: 694};
/** Corners of the two push buttons. */
const BOOT = {x: 211, y: 536};
const RST = {x: 176, y: 712};

/** `part` LEDs light up while the studio port they belong to is used. */
const LEDS = [
    {ref: 'USR', x: 384, y: 545, color: '#288cff', mode: 'part', port: 'USR'},
    {ref: 'NET', x: 430, y: 545, color: '#28dc6e', mode: 'off'},
    {ref: '5V', x: 372, y: 718, color: '#ff2828', mode: 'power'},
    {ref: '3.3V', x: 410, y: 718, color: '#28dc6e', mode: 'power'}
];
const HOLES = [[22, 18, 7], [578, 18, 7], [22, 742, 7], [578, 742, 7]];

/**
 * Parts on the board that a project can use, by studio port id. cardX: where the part's card hangs
 * below the board.
 */
const SPOTS = {
    ONBOARD: {...S3_MODULE, cardX: 300},
    BTN: {x: 202, y: 525, w: 40, d: 40, h: 13, cardX: -30},
    USR: {x: 364, y: 525, w: 40, d: 40, h: 5, cardX: 630}
};

const S3_JACKS = PORT_DEFS.map(jackRecord);

export {
    BOOT,
    BOTTOM_PINS,
    HOLES,
    LEDS,
    PASSIVES,
    PORT_DEFS,
    POWER,
    REGULATOR,
    RST,
    S3,
    S3_JACKS,
    S3_MODULE,
    SIDE_PINS,
    SPOTS,
    STUBS,
    TRACES,
    USB
};
