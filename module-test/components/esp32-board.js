import {Group} from 'three';

import {CARD, STUB} from '../lib/board-data.js';
import {PCB_COLOR} from '../lib/pcb.js';
import {BLACK} from '../lib/parts.js';
import {
    DEFS,
    DRILL,
    GOLD_PAD,
    LEG,
    SILK,
    addLeds,
    buildButton,
    buildIc,
    buildJacks,
    buildModulePcb,
    buildPassive,
    buildPcb,
    buildUsb,
    copper,
    holePads,
    ledPads,
    modulePads,
    passiveNames,
    passivePads,
    silk,
    viaPad
} from './board-parts.js';
import {
    ESP_MODULE,
    HOLES,
    HUB,
    HUB_PORTS,
    HUB_SCALE as S,
    LEDS,
    OPEN_ROT,
    PASSIVES,
    POWER,
    TRACES,
    TRACE_POINTS
} from './hub-layout.js';

/*
 * RJ11 Hub: ESP32 maker board with 13 RJ11 jacks and USB-C, on the purple house PCB.
 * Layout (hub-layout.js) is drawn in hub units (HUB.w × HUB.h, SVG-style y down) and scaled
 * by S into world units so the jacks match the module sockets.
 */

/** Where the module's castellations are along its long edges and its bottom edge. */
const SIDE_PINS = Array.from({length: 13}, (_, i) => 80 + (i * 10));
const BOTTOM_PINS = Array.from({length: 12}, (_, i) => 22 + (i * 10));

// ---- Artwork ----------------------------------------------------------------

/** Silkscreen jack names: [hub jack id, x, y, rotation]. */
const JACK_SILK = [
    ['A4', 157, 58, 90], ['N01', 157, 104, 90], ['STEPPER1', 157, 246, 90], ['A1', 157, 382, 90], ['D13', 157, 537, 90],
    ['A3', 396, 186, -90], ['A2', 396, 333, -90], ['UART1', 396, 458, -90], ['J0', 396, 628, -90],
    ['I2C', 238, 124, 180], ['I2C1', 312, 124, 180], ['RJ11', 285, 613, 0]
];

/**
 * The board's top: purple mask, raised copper traces, gold pads, white silkscreen.
 * labels: hub jack id → the name to print beside that jack (defaults to the id).
 */
const boardTopSvg = (labels = {}) => {
    let s = `${DEFS}<rect width="${HUB.w}" height="${HUB.h}" fill="${PCB_COLOR}"/>`;
    const all = Object.keys(TRACES).reduce((list, k) => list.concat(TRACES[k]), []);
    const stubs = [230, 250, 270, 290, 310].map(x => [[x, 355], [x, 378]]);
    const shorts = [[[212, 407], [212, 467]], [[332, 407], [332, 440], [282, 440]], [[262, 440], [252, 440], [252, 407]]];
    s += copper([...all, ...stubs, ...shorts], 3);
    s += copper([POWER], 6);
    stubs.forEach(([[x]]) => {
        s += viaPad(x, 380);
    });
    s += modulePads(ESP_MODULE, SIDE_PINS, BOTTOM_PINS);
    s += passivePads(PASSIVES);
    s += ledPads(LEDS);
    // U4 SOIC legs, U1 SOT-223 legs and tab, SOT-23 legs
    for (let i = 0; i < 8; i++) {
        const y = 474 + (i * 6.6);
        s += `<rect x="260" y="${y - 1.6}" width="9" height="3.2" fill="${LEG}"/><rect x="301" y="${y - 1.6}" width="9" height="3.2" fill="${LEG}"/>`;
    }
    [212, 223, 234].forEach(x => {
        s += `<rect x="${x - 2.5}" y="512" width="5" height="12" fill="${LEG}"/>`;
    });
    s += `<rect x="217" y="548" width="12" height="7" fill="${LEG}"/>`;
    [471, 481].forEach(y => {
        s += `<rect x="333" y="${y - 1.5}" width="5" height="3" fill="${LEG}"/>`;
    });
    s += `<rect x="345" y="474.5" width="5" height="3" fill="${LEG}"/>`;
    // fuse and ZGA diode pads
    s += `<rect x="203" y="576" width="5" height="8" fill="${GOLD_PAD}"/><rect x="216" y="576" width="5" height="8" fill="${GOLD_PAD}"/>`;
    s += `<rect x="238" y="577" width="6" height="10" fill="${GOLD_PAD}"/><rect x="260" y="577" width="6" height="10" fill="${GOLD_PAD}"/>`;
    s += holePads(HOLES);
    // 5V / GND / 3.3V header pads
    [['5V', 676], ['GND', 700], ['3.3V', 724]].forEach(([t, y]) => {
        s += `<rect x="468" y="${y - 9}" width="84" height="18" fill="none" stroke="${SILK}" stroke-width="1"/>`;
        for (let i = 0; i < 5; i++) {
            const x = 477 + (i * 16);
            s += `<circle cx="${x}" cy="${y}" r="6" fill="${GOLD_PAD}"/><circle cx="${x}" cy="${y}" r="2.6" fill="${DRILL}"/>`;
        }
        s += silk(t, 462, y, 11, 0, 'end');
    });
    // port labels
    JACK_SILK.forEach(([id, x, y, rot]) => {
        s += silk(labels[id] || id, x, y, 10, rot);
    });
    s += passiveNames(PASSIVES);
    s += silk('U4', 252, 497, 9, -90) + silk('U1', 250, 536, 9) + silk('U1', 341, 463, 7) + silk('ZGA', 252, 569, 8) +
        silk('PWR_LED1', 330, 579, 8);
    LEDS.forEach(l => {
        s += silk(l.ref, l.x, 547, 6.5);
    });
    s += silk('RST', 33, 728, 11) + silk('BOOT', 120, 724, 11) + silk('LMS', 190, 656, 11) + silk('USB1', 380, 674, 10);
    s += `<circle cx="190" cy="398" r="1.6" fill="${SILK}"/><circle cx="264" cy="466" r="1.6" fill="${SILK}"/>`;
    return s;
};

const CAN_TEXT = '<text x="18" y="38" font-family=\'"Chakra Petch", "Arial Narrow", sans-serif\' font-weight="700" font-size="23" fill="#3a3832">ESP-32</text>' +
    '<text x="18" y="66" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="17" fill="#3a3832">CE</text>' +
    '<circle cx="30" cy="84" r="5" fill="none" stroke="#3a3832" stroke-width="1.2"/>' +
    '<text x="42" y="88" font-family="monospace" font-size="9.5" fill="#3a3832">111S3-3100</text>' +
    '<text x="18" y="106" font-family="monospace" font-size="9.5" fill="#3a3832">PRC::DB60K1B408</text>';

// ---- Ports ------------------------------------------------------------------

/** Port records in world units, shaped like the studio's (side, kind, pos.cableX/Y, pos.cardX/Y). */
const PORTS = HUB_PORTS.map(port => {
    const [mx, my] = [port.pos.x, port.pos.y];
    const card = {
        left: [mx - STUB - CARD.w, my - (CARD.h / 2)],
        right: [mx + STUB, my - (CARD.h / 2)],
        top: [mx - (CARD.w / 2), my - STUB - CARD.h],
        bottom: [mx - (CARD.w / 2), my + STUB]
    }[port.side];
    return {...port, pos: {...port.pos, cardX: card[0], cardY: card[1]}};
});

// ---- Build ------------------------------------------------------------------

/**
 * The PCB and everything soldered to it, built in hub units inside a group scaled by S.
 * labels: silkscreen names for the jacks (see boardTopSvg).
 */
const buildBoard = (kit, {labels = null} = {}) => {
    const group = new Group();
    group.scale.setScalar(S);
    const topKey = labels ? `hub-top:${Object.keys(labels).map(k => `${k}=${labels[k]}`).join(',')}` : 'hub-top';

    group.add(buildPcb(kit, HUB, topKey, boardTopSvg(labels || {})));
    group.add(...buildModulePcb(kit, ESP_MODULE, {key: 'hub', side: SIDE_PINS, bottom: BOTTOM_PINS, can: CAN_TEXT}));

    // U4 SOIC, U1 SOT-223, small SOT-23
    group.add(buildIc(kit, 'hub-ic-u4', {x: 267, y: 469, w: 36, d: 57, h: 9, dot: {x: 7, y: 7}}));
    group.add(buildIc(kit, 'hub-ic-u1', {x: 206, y: 522, w: 34, d: 28, h: 11}));
    group.add(buildIc(kit, 'hub-ic-sot', {x: 337, y: 470, w: 9, d: 13, h: 6}));

    PASSIVES.forEach(part => group.add(buildPassive(kit, part)));

    // fuse and ZGA diode
    group.add(kit.box({
        x: 205,
        y: 576,
        w: 14,
        d: 8,
        h: 5,
        color: '#bdb6aa',
        faces: {t: {map: kit.tex.svg('hub-fuse', 14, 8, '<rect width="14" height="8" fill="#e4ddd2"/>' +
            '<rect width="2.8" height="8" fill="#d2d3d0"/><rect x="11.2" width="2.8" height="8" fill="#d2d3d0"/>' +
            '<rect x="4.9" width="4.2" height="8" fill="#c0392b"/>', {ppu: 8, base: '#e4ddd2'}), rough: 0.5}}
    }));
    group.add(kit.box({
        x: 242,
        y: 577.5,
        w: 20,
        d: 9,
        h: 6,
        color: '#141414',
        faces: {t: {map: kit.tex.svg('hub-zga', 20, 9, '<rect width="20" height="9" fill="#1a1a1a"/>' +
            '<rect x="2.8" width="2" height="9" fill="#9a9a96"/>', {ppu: 8, base: '#1a1a1a'}), rough: 0.5}}
    }));

    const leds = addLeds(kit, group, LEDS);

    // RST and BOOT
    group.add(...buildButton(kit, 22, 690), ...buildButton(kit, 109, 686));

    // LMS slide switch
    group.add(kit.box({x: 177, y: 668, w: 26, d: 74, h: 12, color: BLACK}));
    group.add(kit.box({x: 184, y: 690, w: 12, d: 20, h: 7, z: 12, color: {color: '#3a3a3a', rough: 0.5}}));

    group.add(...buildUsb(kit, 352, 684));

    return {group, leds};
};

/** The 13 RJ11 jacks with their colour stripes, in world units. */
const buildPorts = (kit, theme = 'dark') => buildJacks(kit, PORTS, theme);

/** The RJ11 Hub board with its jacks, in world coordinates. */
const buildBoardScene = (kit, {theme = 'dark'} = {}) => {
    const group = new Group();
    group.name = 'esp32-board';
    const board = buildBoard(kit);
    group.add(board.group);
    const ports = buildPorts(kit, theme);
    ports.forEach(p => group.add(p.jack));
    group.userData.ports = ports;
    group.userData.leds = board.leds;
    return group;
};

export {HUB, S as HUB_SCALE, PORTS, TRACE_POINTS, OPEN_ROT, boardTopSvg, buildBoard, buildPorts, buildBoardScene};

export default {
    id: 'esp32-board',
    name: 'ESP32 RJ11 Hub',
    category: 'board',
    kind: 'board',
    buildScene: buildBoardScene
};
