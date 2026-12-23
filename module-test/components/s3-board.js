import {Group} from 'three';

import {CARD, STUB} from '../lib/board-data.js';
import {
    DEFS,
    LEG,
    addLeds,
    buildButton,
    buildIc,
    buildJacks,
    buildModulePcb,
    buildPassive,
    buildPcb,
    buildUsb,
    buttonPads,
    copper,
    holePads,
    ledPads,
    modulePads,
    passivePads,
    silk,
    usbPads
} from './board-parts.js';
import {HUB_SCALE as S} from './jack-layout.js';
import {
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
    TRACES,
    USB
} from './s3-layout.js';

/*
 * The TinkerBit ESP32-S3: 10 RJ11 jacks and USB-C on a blue PCB. Where everything sits is in s3-layout.js.
 */

/** The board's top: blue mask, raised copper, gold pads and white silkscreen. */
const boardTopSvg = () => {
    const wires = Object.keys(TRACES).reduce((list, id) => list.concat(TRACES[id]), []);
    let s = `${DEFS}<rect width="${S3.w}" height="${S3.h}" fill="${COLORS.pcb}"/>`;
    s += copper(wires, 2.4, COLORS) + copper(POWER, 6, COLORS);
    s += modulePads(S3_MODULE, SIDE_PINS, BOTTOM_PINS) + passivePads(PASSIVES) + ledPads(LEDS) + holePads(HOLES) +
        usbPads(USB) + buttonPads(BOOT) + buttonPads(RESET);
    // U1's tab and its three legs
    const {x, y, w, d} = REGULATOR;
    s += `<rect x="${x + 14}" y="${y - 14}" width="28" height="16" fill="${LEG}"/>`;
    [8, 28, 48].forEach(at => {
        s += `<rect x="${x + at - 3.5}" y="${y + d - 2}" width="7" height="15" fill="${LEG}"/>`;
    });
    // Each jack's name beside its back edge, turned like on the board
    PORT_DEFS.forEach(jack => {
        const row = jack.y + (jack.d / 2);
        s += jack.open === 'W' ? silk(jack.id, 120, row, 16, 90) : silk(jack.id, S3.w - 120, row, 16, -90);
    });
    LEDS.forEach(led => {
        s += silk(led.ref, led.x, led.y - 18, 13, -90, 'start');
    });
    PRINT.forEach(print => {
        s += silk(...print);
    });
    return s;
};

const CAN_TEXT = '<text x="14" y="38" font-family=\'"Chakra Petch", "Arial Narrow", sans-serif\' font-weight="700" font-size="23" fill="#3a3832">ESP32-S3</text>' +
    '<text x="14" y="66" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="15" fill="#3a3832">WROOM-1</text>' +
    '<text x="14" y="88" font-family="monospace" font-size="11" fill="#3a3832">N16R8</text>';

/** The PCB and everything soldered to it but the jacks, scaled into world units. */
const buildBoard = kit => {
    const group = new Group();
    group.scale.setScalar(S);
    group.add(buildPcb(kit, S3, 's3-top', boardTopSvg(), COLORS));
    group.add(...buildModulePcb(kit, S3_MODULE, {key: 's3', side: SIDE_PINS, bottom: BOTTOM_PINS, text: CAN_TEXT}));
    group.add(buildIc(kit, 's3-ic-u1', REGULATOR));
    PASSIVES.forEach(part => group.add(buildPassive(kit, part)));
    const leds = addLeds(kit, group, LEDS);
    group.add(...buildButton(kit, BOOT), ...buildButton(kit, RESET), ...buildUsb(kit, USB));
    return {group, leds};
};

/** Port records in world units, shaped like the studio's (side, kind, pos.cableX/Y, pos.cardX/Y). */
const PORTS = S3_JACKS.map(port => {
    const [mx, my] = [port.pos.x, port.pos.y];
    const card = {
        left: [mx - STUB - CARD.w, my - (CARD.h / 2)],
        right: [mx + STUB, my - (CARD.h / 2)]
    }[port.side];
    return {...port, pos: {...port.pos, cardX: card[0], cardY: card[1]}};
});

/** Each jack's traces in world units (for lighting up the active one). */
const TRACE_POINTS = Object.keys(TRACES).reduce((all, id) => {
    all[id] = TRACES[id].map(line => line.map(([x, y]) => [x * S, y * S]));
    return all;
}, {});

/** The board with its jacks, in world coordinates. */
const buildBoardScene = (kit, {theme = 'dark'} = {}) => {
    const group = new Group();
    group.name = 's3-board';
    const board = buildBoard(kit);
    group.add(board.group);
    const ports = buildJacks(kit, PORTS, theme);
    ports.forEach(p => group.add(p.jack));
    group.userData.ports = ports;
    group.userData.leds = board.leds;
    return group;
};

export {PORTS, TRACE_POINTS, boardTopSvg, buildBoard, buildBoardScene};

export default {
    id: 's3-board',
    name: 'TinkerBit ESP32-S3',
    category: 'board',
    kind: 'board',
    buildScene: buildBoardScene
};
