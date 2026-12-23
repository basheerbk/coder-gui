import {SLAB_T} from '../lib/board-data.js';
import {at} from '../lib/kit.js';
import {BLACK, buildJack, chipTopSvg, glowDecal, ownCopy, passiveTexture} from '../lib/parts.js';
import {HUB_SCALE as S, OPEN_ROT, pathD} from './jack-layout.js';

/*
 * What a board drawing is made of: copper, silkscreen and the parts every board has. All but the
 * jacks are in drawing units (SVG-style, y down); a board scales its whole group by HUB_SCALE into
 * world units.
 */

const T = SLAB_T / S;

const SILK = '#f4f4f0';
const GOLD_PAD = 'url(#hPad)';
const DRILL = 'url(#hDrill)';
const LEG = '#c9ccce';
const SILK_FONT = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", system-ui, sans-serif';

// ---- Artwork ----------------------------------------------------------------

const silk = (t, x, y, size = 9, rot = 0, anchor = 'middle') => (
    `<text x="${x}" y="${y}" font-family='${SILK_FONT}' font-weight="600" font-size="${size}" fill="${SILK}" ` +
    `text-anchor="${anchor}" dominant-baseline="middle"${rot ? ` transform="rotate(${rot} ${x} ${y})"` : ''}>${t}</text>`
);

const DEFS = '<defs>' +
    '<linearGradient id="hPad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dc93"/><stop offset="1" stop-color="#b88f37"/></linearGradient>' +
    '<radialGradient id="hDrill" cx=".6" cy=".6" r=".6"><stop offset="0" stop-color="#121212"/><stop offset="1" stop-color="#2e2e2c"/></radialGradient>' +
    '</defs>';

/** Raised copper: traces w wide with their shadow and a lit edge. */
const copper = (list, w, {trace, traceLight}) => {
    const group = width => list.map(p => (
        `<path d="${pathD(p)}" fill="none" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
    )).join('');
    return `<g stroke="rgba(0,0,0,.22)" transform="translate(.7 .9)">${group(w + 0.6)}</g>` +
        `<g stroke="${trace}">${group(w)}</g>` +
        `<g stroke="${traceLight}" transform="translate(-.5 -.6)" opacity=".7">${group(w * 0.3)}</g>`;
};

/** Pads under the ESP32 module at (x, y): its left and right pins, then the bottom ones. */
const modulePads = ({x, y, w, d}, side, bottom) => side.map(at => (
    `<rect x="${x - 6}" y="${y + at - 3}" width="8" height="6" fill="${GOLD_PAD}"/>` +
    `<rect x="${x + w - 2}" y="${y + at - 3}" width="8" height="6" fill="${GOLD_PAD}"/>`
)).join('') + bottom.map(at => (
    `<rect x="${x + at - 3}" y="${y + d - 2}" width="6" height="7" fill="${GOLD_PAD}"/>`
)).join('');

/**
 * Small parts with two ends, by kind: body w × d (lying h) and h tall; pad: size of a pad; reach: how far the
 * pads go from the middle.
 */
const SMALL = {
    R: {w: 14, d: 7, h: 4.5, pad: [8, 8], reach: 11},
    C: {w: 17, d: 11, h: 7, pad: [9, 12], reach: 14.5},
    D: {w: 15, d: 11, h: 8, pad: [7, 4.5], reach: 13.5},
    S: {w: 25, d: 16, h: 15, pad: [9, 11], reach: 21}
};

const padPair = (x, y, [long, wide], reach, o) => [-reach, reach - long].map(at => (o === 'v' ?
    `<rect x="${x - (wide / 2)}" y="${y + at}" width="${wide}" height="${long}" fill="${GOLD_PAD}"/>` :
    `<rect x="${x + at}" y="${y - (wide / 2)}" width="${long}" height="${wide}" fill="${GOLD_PAD}"/>`
)).join('');

const passivePads = list => list.map(([, kind, x, y, o]) => padPair(x, y, SMALL[kind].pad, SMALL[kind].reach, o)).join('');

const ledPads = leds => leds.map(l => padPair(l.x, l.y, [7, 11], 13, 'v')).join('');

const buttonPads = ({x, y}) => padPair(x, y, [9, 16], 25, 'v');

/** Screw holes [x, y, radius] without copper: a thin rim, dark inside. */
const holePads = holes => holes.map(([x, y, r]) => (
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${DRILL}" stroke="#a89a63" stroke-width="1.2"/>`
)).join('');

/** The module's black PCB from above, with its gold half-holes (side: down each long edge). */
const moduleTop = ({w, d}, side, bottom) => `<rect width="${w}" height="${d}" fill="#141414"/>` +
    // The antenna
    '<path d="M16,49 V8 H36 V25 H60 V8 H84 V25 H107 V8 H138 V49 M117,8 V49" fill="none" stroke="#4a4a46" stroke-width="4"/>' +
    `<rect width="${w}" height="${d}" fill="none" stroke="#2a2a2a" stroke-width="1.5"/>` +
    side.map(y => (
        `<path d="M0,${y - 3} A3,3 0 0 1 0,${y + 3} Z" fill="#c9a34c"/><path d="M${w},${y - 3} A3,3 0 0 0 ${w},${y + 3} Z" fill="#c9a34c"/>`
    )).join('') +
    bottom.map(x => `<path d="M${x - 3},${d} A3,3 0 0 1 ${x + 3},${d} Z" fill="#c9a34c"/>`).join('');

/** The shield can from above; `text` is what is printed on it. */
const canTop = ({w, d}, text) => '<defs><linearGradient id="hCan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ddd9cf"/>' +
    '<stop offset=".55" stop-color="#b9b4a8"/><stop offset="1" stop-color="#d0ccc2"/></linearGradient></defs>' +
    `<rect width="${w}" height="${d}" rx="2" fill="url(#hCan)"/>` +
    `<rect x="1" y="1" width="${w - 2}" height="${d - 2}" rx="2" fill="none" stroke="rgba(0,0,0,.18)"/>${text}` +
    `<circle cx="12" cy="${d - 12}" r="3" fill="#1a1a1a"/>`;

const USB_TOP = '<defs><linearGradient id="hUsb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6e7e8"/>' +
    '<stop offset=".5" stop-color="#a9acaf"/><stop offset="1" stop-color="#d4d6d8"/></linearGradient></defs>' +
    '<rect width="76" height="62" rx="3" fill="url(#hUsb)"/><rect x="4" width="68" height="4" fill="#1a1b1d"/>' +
    '<path d="M16,9 H30 V15 H16 Z M46,9 H60 V15 H46 Z" fill="rgba(0,0,0,.45)"/>';

const USB_FRONT = '<rect width="76" height="28" fill="#c9cbcd"/>' +
    '<rect x="6" y="5" width="64" height="18" rx="9" fill="#141516" stroke="#8d9093" stroke-width="1.4"/>' +
    '<rect x="18" y="12" width="40" height="4" rx="1" fill="#2e3033"/>' +
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<rect x="${20 + (i * 4)}" y="12.4" width="2" height="3.2" fill="#d6b25a"/>`).join('');

/** The USB socket's row of pins and the two shell tabs on each side. */
const usbPads = ({x, y}) => Array.from({length: 12}, (_, i) => (
    `<rect x="${x + 9 + (i * 4.9)}" y="${y - 7}" width="3.4" height="9" fill="${GOLD_PAD}"/>`
)).join('') + [2, 38].map(at => (
    `<rect x="${x - 4}" y="${y + at}" width="84" height="16" rx="4" fill="${GOLD_PAD}"/>`
)).join('');

/** Gold half-holes along one edge of the ESP32 module, as a len × 8 strip. */
const castStrip = (len, positions) => `<rect width="${len}" height="8" fill="#151515"/>` +
    positions.map(p => `<rect x="${p - 2.5}" y="0" width="5" height="8" fill="#c9a34c"/>`).join('');

// ---- Parts ------------------------------------------------------------------

/** The bare PCB. key names the texture, so it must differ between boards and label sets. */
const buildPcb = (kit, {w, h, r}, key, topSvg, colors) => kit.slab({
    x: 0,
    y: 0,
    w,
    d: h,
    h: T,
    z: -T,
    r,
    top: {map: kit.tex.svg(key, w, h, topSvg, {ppu: 4, base: colors.pcb}), rough: 0.6},
    side: {color: colors.edge, rough: 0.7}
});

/** The ESP32 module: black PCB with castellations, then the shield can. key as for buildPcb. */
const buildModulePcb = (kit, {x, y, w, d, can}, {key, side, bottom, text}) => {
    const mod = {x, y, w, d, h: 8, z: 0};
    const castMat = (edge, len, pos) => ({map: kit.tex.svg(`${key}-cast-${edge}`, len, 8, castStrip(len, pos), {ppu: 6, base: '#151515'}), rough: 0.4});
    return [
        kit.box({
            ...mod,
            color: {color: '#151515', rough: 0.5},
            faces: {t: {map: kit.tex.svg(`${key}-esp-top`, w, d, moduleTop({w, d}, side, bottom), {ppu: 5, base: '#141414'}), rough: 0.5}}
        }),
        kit.sideDecal({...mod, face: 's', material: castMat('s', w, bottom)}),
        kit.sideDecal({...mod, face: 'w', material: castMat('w', d, side)}),
        kit.sideDecal({...mod, face: 'e', material: castMat('e', d, side.map(p => d - p))}),
        kit.box({
            x: x + can.x,
            y: y + can.y,
            w: can.w,
            d: can.d,
            h: 14,
            z: 8,
            color: {color: '#bdb8ac', rough: 0.35, metal: 0.75},
            faces: {t: {map: kit.tex.svg(`${key}-can`, can.w, can.d, canTop(can, text), {ppu: 5, base: '#c9c4b8'}), rough: 0.38, metal: 0.55}}
        })
    ];
};

const buildIc = (kit, key, {x, y, w, d, h, dot}) => kit.box({
    x,
    y,
    w,
    d,
    h,
    color: BLACK,
    faces: {t: {map: kit.tex.svg(key, w, d, chipTopSvg(w, d, dot), {ppu: 6, base: '#1a1b1d'}), rough: 0.45}}
});

const buildPassive = (kit, [, kind, x, y, o]) => {
    const v = o === 'v';
    const size = SMALL[kind];
    const [w, d] = v ? [size.d, size.w] : [size.w, size.d];
    const map = kind === 'R' || kind === 'C' ?
        passiveTexture(kit, kind, !v) :
        kit.tex.svg(`diode:${w}:${d}`, w, d, chipTopSvg(w, d), {ppu: 6, base: '#1a1b1d'});
    return kit.box({
        x: x - (w / 2),
        y: y - (d / 2),
        w,
        d,
        h: size.h,
        color: kind === 'C' ? '#8a6641' : '#121212',
        faces: {t: {map, rough: 0.45}}
    });
};

/** Status LEDs with their glow: adds them to the group, returns [{mode, port, glow}] to animate. */
const addLeds = (kit, group, leds) => leds.map(led => {
    group.add(kit.box({x: led.x - 5, y: led.y - 8, w: 10, d: 16, h: 4, color: {color: '#ece9e0', rough: 0.4}}));
    const dot = kit.cylinder({cx: led.x, cy: led.y, r: 3, z0: 4, z1: 4.4, side: kit.basic({color: led.color}), seg: 20});
    dot.castShadow = false;
    group.add(dot);
    const glow = glowDecal(kit, {cx: led.x, cy: led.y, size: 44, z: 4.6, color: led.color, opacity: led.mode === 'power' ? 0.9 : 0.35});
    group.add(glow);
    return {mode: led.mode, port: led.port, glow};
});

/** A 26 × 37 push button with its middle at (x, y). */
const buildButton = (kit, {x, y}) => [
    kit.box({x: x - 13, y: y - 18.5, w: 26, d: 37, h: 9, color: {color: '#d3d5d7', rough: 0.35, metal: 0.4}}),
    kit.cylinder({
        cx: x,
        cy: y,
        r: 8,
        z0: 9,
        z1: 13,
        side: {color: '#2b2b2b', rough: 0.55},
        top: {color: '#444444', rough: 0.5},
        seg: 24
    })
];

/** USB-C receptacle opening to the south edge. */
const buildUsb = (kit, {x, y}) => {
    const usb = {x, y, w: 76, d: 62, h: 28, z: 0};
    return [
        kit.box({
            ...usb,
            color: {color: '#b8babc', rough: 0.3, metal: 0.85},
            faces: {t: {map: kit.tex.svg('hub-usb-top', 76, 62, USB_TOP, {ppu: 6, base: '#c9cbcd'}), rough: 0.3, metal: 0.7}}
        }),
        kit.sideDecal({
            ...usb,
            face: 's',
            material: {map: kit.tex.svg('hub-usb-front', 76, 28, USB_FRONT, {ppu: 6, base: '#c9cbcd'}), rough: 0.35, metal: 0.5}
        })
    ];
};

/** RJ11 jacks (jackRecord in jack-layout.js) with their colour stripes, in world units. */
const buildJacks = (kit, ports, theme = 'dark') => ports.map(port => {
    const color = port.colors[theme] || port.colors.dark;
    const fp = port.footprint;
    const jack = buildJack(kit, {color, D: port.jack.D, Wd: port.jack.Wd});
    const [cx, cy] = at(fp.x + (fp.w / 2), fp.y + (fp.d / 2));
    jack.position.set(cx, cy, 0);
    jack.rotation.z = OPEN_ROT[port.open];
    jack.traverse(obj => {
        if (obj.isMesh) {
            obj.material = Array.isArray(obj.material) ? obj.material.map(ownCopy) : ownCopy(obj.material);
            obj.userData.portId = port.id;
        }
    });
    return {port, jack, color};
});

export {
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
    buttonPads,
    copper,
    holePads,
    ledPads,
    modulePads,
    passivePads,
    silk,
    usbPads
};
