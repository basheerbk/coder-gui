import {Group} from 'three';

import {PCB_COLOR} from '../lib/pcb.js';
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
    copper,
    holePads,
    ledPads,
    modulePads,
    passiveNames,
    passivePads,
    silk,
    viaPad
} from './board-parts.js';
import {HUB_SCALE as S} from './hub-layout.js';
import {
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
    STUBS,
    TRACES,
    USB
} from './s3-layout.js';

/*
 * The TinkerBit ESP32-S3 on the purple house PCB, drawn like the RJ11 Hub (esp32-board.js). Where
 * everything sits is in s3-layout.js, which is a guess until we have the real board's layout.
 */

/** The board's top: purple mask, raised copper, gold pads and white silkscreen. */
const boardTopSvg = () => {
    const wires = Object.keys(TRACES).reduce((list, id) => list.concat(TRACES[id]), []);
    let s = `${DEFS}<rect width="${S3.w}" height="${S3.h}" fill="${PCB_COLOR}"/>`;
    s += copper(wires.concat(STUBS), 3) + copper([POWER], 6);
    STUBS.forEach(line => {
        s += viaPad(...line[line.length - 1]);
    });
    s += modulePads(S3_MODULE, SIDE_PINS, BOTTOM_PINS) + passivePads(PASSIVES) + ledPads(LEDS) + holePads(HOLES);
    // U1's three legs and its tab
    const {x, y, w, d} = REGULATOR;
    [6, 17, 28].forEach(at => {
        s += `<rect x="${x + at - 2.5}" y="${y - 10}" width="5" height="12" fill="${LEG}"/>`;
    });
    s += `<rect x="${x + 11}" y="${y + d - 2}" width="12" height="7" fill="${LEG}"/>`;
    // Each jack's name beside its back edge, clear of the traces
    PORT_DEFS.forEach(jack => {
        const row = jack.y + (jack.d / 2);
        s += jack.open === 'W' ? silk(jack.id, 157, row - 36, 12, 90) : silk(jack.id, S3.w - 157, row - 36, 12, -90);
    });
    LEDS.forEach(led => {
        s += silk(led.ref, led.x, led.y - 14, 9);
    });
    s += passiveNames(PASSIVES) + silk('U1', x + w + 8, y + (d / 2), 9, -90) +
        silk('BOOT', BOOT.x + 11, BOOT.y - 9, 11) + silk('RST', RST.x + 11, RST.y - 9, 11) +
        silk('USB1', USB.x + 28, USB.y - 8, 9) + silk('TinkerBit S3', S3.w / 2, 664, 18);
    return s;
};

const CAN_TEXT = '<text x="14" y="38" font-family=\'"Chakra Petch", "Arial Narrow", sans-serif\' font-weight="700" font-size="23" fill="#3a3832">ESP32-S3</text>' +
    '<text x="14" y="66" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="15" fill="#3a3832">WROOM-1</text>' +
    '<text x="14" y="88" font-family="monospace" font-size="11" fill="#3a3832">N16R8</text>';

/** The PCB and everything soldered to it but the jacks, scaled into world units. */
const buildBoard = kit => {
    const group = new Group();
    group.scale.setScalar(S);
    group.add(buildPcb(kit, S3, 's3-top', boardTopSvg()));
    group.add(...buildModulePcb(kit, S3_MODULE, {key: 's3', side: SIDE_PINS, bottom: BOTTOM_PINS, can: CAN_TEXT}));
    group.add(buildIc(kit, 's3-ic-u1', REGULATOR));
    PASSIVES.forEach(part => group.add(buildPassive(kit, part)));
    const leds = addLeds(kit, group, LEDS);
    group.add(...buildButton(kit, BOOT.x, BOOT.y), ...buildButton(kit, RST.x, RST.y), ...buildUsb(kit, USB.x, USB.y));
    return {group, leds};
};

/** The 10 RJ11 jacks with their colour stripes, in world units. */
const buildPorts = (kit, theme = 'dark') => buildJacks(kit, S3_JACKS, theme);

export {boardTopSvg, buildBoard, buildPorts};
