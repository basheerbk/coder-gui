import {SLAB_T} from '../lib/board-data.js';
import {at} from '../lib/kit.js';
import {PCB_COLOR, PCB_EDGE} from '../lib/pcb.js';
import {BLACK, buildJack, chipTopSvg, glowDecal, ownCopy, passiveTexture} from '../lib/parts.js';
import {HUB_SCALE as S, OPEN_ROT, pathD} from './hub-layout.js';

/*
 * What the main boards' drawings share: copper, silkscreen and the parts every board has. All but
 * the jacks are in hub units (SVG-style, y down); a board scales its whole group by HUB_SCALE into
 * world units.
 */

const T = SLAB_T / S;

const SILK = '#f4f4f0';
const TRACE = '#6531a3';
const TRACE_HI = '#8455c4';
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
const copper = (list, w) => {
    const group = width => list.map(p => (
        `<path d="${pathD(p)}" fill="none" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
    )).join('');
    return `<g stroke="rgba(0,0,0,.22)" transform="translate(.7 .9)">${group(w + 0.6)}</g>` +
        `<g stroke="${TRACE}">${group(w)}</g>` +
        `<g stroke="${TRACE_HI}" transform="translate(-.5 -.6)" opacity=".7">${group(w * 0.3)}</g>`;
};

const viaPad = (x, y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${GOLD_PAD}"/><circle cx="${x}" cy="${y}" r="1.4" fill="#1a1a1a"/>`;

/** Pads under the ESP32 module at (x, y): its left and right pins, then the bottom ones. */
const modulePads = ({x, y, w, d}, side, bottom) => side.map(at => (
    `<rect x="${x - 6}" y="${y + at - 2}" width="8" height="4" fill="${GOLD_PAD}"/>` +
    `<rect x="${x + w - 2}" y="${y + at - 2}" width="8" height="4" fill="${GOLD_PAD}"/>`
)).join('') + bottom.map(at => (
    `<rect x="${x + at - 2}" y="${y + d - 2}" width="4" height="7" fill="${GOLD_PAD}"/>`
)).join('');

const passivePads = list => list.map(([, , x, y, o]) => (o === 'v' ?
    `<rect x="${x - 4.5}" y="${y - 9}" width="9" height="5" fill="${GOLD_PAD}"/><rect x="${x - 4.5}" y="${y + 4}" width="9" height="5" fill="${GOLD_PAD}"/>` :
    `<rect x="${x - 10}" y="${y - 4.5}" width="5" height="9" fill="${GOLD_PAD}"/><rect x="${x + 5}" y="${y - 4.5}" width="5" height="9" fill="${GOLD_PAD}"/>`
)).join('');

const ledPads = leds => leds.map(l => (
    `<rect x="${l.x - 4}" y="${l.y - 8}" width="8" height="4" fill="${GOLD_PAD}"/><rect x="${l.x - 4}" y="${l.y + 4}" width="8" height="4" fill="${GOLD_PAD}"/>`
)).join('');

/** Mounting holes [x, y, radius]: gold ring, dark drill. */
const holePads = holes => holes.map(([x, y, r]) => (
    `<circle cx="${x}" cy="${y}" r="${r + 3}" fill="${GOLD_PAD}"/><circle cx="${x}" cy="${y}" r="${r - 1}" fill="${DRILL}"/>`
)).join('');

const passiveNames = list => list.map(([ref, , x, y, o]) => (
    o === 'v' ? silk(ref, x - 8, y, 7, -90) : silk(ref, x, y - 10, 7)
)).join('');

/** The module's black PCB from above, with its gold half-holes (side: down each long edge). */
const moduleTop = (side, bottom) => '<rect width="154" height="215" fill="#141414"/>' +
    '<path d="M14,12 H140 M14,12 V60 M28,12 V52 H40 V20 H52 V52 H64 V20 H76 V52 H88 V20 H100 V52 H112 V20 H124 V52" ' +
    'fill="none" stroke="#242424" stroke-width="3.2"/>' +
    '<rect width="154" height="215" fill="none" stroke="#2a2a2a" stroke-width="1.5"/>' +
    side.map(y => (
        `<path d="M0,${y - 3} A3,3 0 0 1 0,${y + 3} Z" fill="#c9a34c"/><path d="M154,${y - 3} A3,3 0 0 0 154,${y + 3} Z" fill="#c9a34c"/>`
    )).join('') +
    bottom.map(x => `<path d="M${x - 3},215 A3,3 0 0 1 ${x + 3},215 Z" fill="#c9a34c"/>`).join('');

/** The shield can from above; `text` is what is printed on it. */
const canTop = text => '<defs><linearGradient id="hCan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ddd9cf"/>' +
    '<stop offset=".55" stop-color="#b9b4a8"/><stop offset="1" stop-color="#d0ccc2"/></linearGradient></defs>' +
    '<rect width="146" height="138" rx="2" fill="url(#hCan)"/>' +
    `<rect x="1" y="1" width="144" height="136" rx="2" fill="none" stroke="rgba(0,0,0,.18)"/>${text}` +
    '<circle cx="12" cy="126" r="3" fill="#1a1a1a"/>';

const USB_TOP = '<defs><linearGradient id="hUsb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6e7e8"/>' +
    '<stop offset=".5" stop-color="#a9acaf"/><stop offset="1" stop-color="#d4d6d8"/></linearGradient></defs>' +
    '<rect width="56" height="68" rx="3" fill="url(#hUsb)"/>' +
    '<line x1="4" y1="20" x2="52" y2="20" stroke="rgba(0,0,0,.25)"/>' +
    '<ellipse cx="18" cy="44" rx="4" ry="6" fill="rgba(0,0,0,.12)"/><ellipse cx="38" cy="44" rx="4" ry="6" fill="rgba(0,0,0,.12)"/>';

const USB_FRONT = '<rect width="56" height="26" fill="#c9cbcd"/>' +
    '<rect x="6" y="5" width="44" height="16" rx="8" fill="#141516" stroke="#8d9093" stroke-width="1.4"/>' +
    '<rect x="15" y="11" width="26" height="4" rx="1" fill="#2e3033"/>' +
    [0, 1, 2, 3, 4, 5].map(i => `<rect x="${17 + (i * 4)}" y="11.4" width="2" height="3.2" fill="#d6b25a"/>`).join('');

/** Gold half-holes along one edge of the ESP32 module, as a len × 8 strip. */
const castStrip = (len, positions) => `<rect width="${len}" height="8" fill="#151515"/>` +
    positions.map(p => `<rect x="${p - 2.5}" y="0" width="5" height="8" fill="#c9a34c"/>`).join('');

// ---- Parts ------------------------------------------------------------------

/** The bare PCB. key names the texture, so it must differ between boards and label sets. */
const buildPcb = (kit, {w, h}, key, topSvg) => kit.slab({
    x: 0,
    y: 0,
    w,
    d: h,
    h: T,
    z: -T,
    r: 8,
    top: {map: kit.tex.svg(key, w, h, topSvg, {ppu: 4, base: PCB_COLOR}), rough: 0.6},
    side: {color: PCB_EDGE, rough: 0.7}
});

/** The ESP32 module: black PCB with castellations, then the shield can. key as for buildPcb. */
const buildModulePcb = (kit, {x, y, w, d}, {key, side, bottom, can}) => {
    const mod = {x, y, w, d, h: 8, z: 0};
    const castMat = (edge, len, pos) => ({map: kit.tex.svg(`${key}-cast-${edge}`, len, 8, castStrip(len, pos), {ppu: 6, base: '#151515'}), rough: 0.4});
    return [
        kit.box({
            ...mod,
            color: {color: '#151515', rough: 0.5},
            faces: {t: {map: kit.tex.svg(`${key}-esp-top`, 154, 215, moduleTop(side, bottom), {ppu: 5, base: '#141414'}), rough: 0.5}}
        }),
        kit.sideDecal({...mod, face: 's', material: castMat('s', 154, bottom)}),
        kit.sideDecal({...mod, face: 'w', material: castMat('w', 215, side)}),
        kit.sideDecal({...mod, face: 'e', material: castMat('e', 215, side.map(p => 215 - p))}),
        kit.box({
            x: x + 4,
            y: y + 73,
            w: 146,
            d: 138,
            h: 14,
            z: 8,
            color: {color: '#bdb8ac', rough: 0.35, metal: 0.75},
            faces: {t: {map: kit.tex.svg(`${key}-can`, 146, 138, canTop(can), {ppu: 5, base: '#c9c4b8'}), rough: 0.38, metal: 0.55}}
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
    const w = v ? 7 : 15;
    const d = v ? 13 : 7;
    return kit.box({
        x: x - (w / 2),
        y: y - (d / 2),
        w,
        d,
        h: kind === 'C' ? 6 : 4.5,
        color: kind === 'C' ? '#8a6641' : '#121212',
        faces: {t: {map: passiveTexture(kit, kind === 'C' ? 'C' : 'R', !v), rough: 0.45}}
    });
};

/** Status LEDs with their glow: adds them to the group, returns [{mode, port, glow}] to animate. */
const addLeds = (kit, group, leds) => leds.map(led => {
    group.add(kit.box({x: led.x - 3, y: led.y - 5, w: 6, d: 10, h: 4, color: {color: '#ece9e0', rough: 0.4}}));
    const dot = kit.cylinder({cx: led.x, cy: led.y, r: 2, z0: 4, z1: 4.4, side: kit.basic({color: led.color}), seg: 20});
    dot.castShadow = false;
    group.add(dot);
    const glow = glowDecal(kit, {cx: led.x, cy: led.y, size: 44, z: 4.6, color: led.color, opacity: led.mode === 'power' ? 0.9 : 0.35});
    group.add(glow);
    return {mode: led.mode, port: led.port, glow};
});

/** A 22 × 18 tactile button with its corner at (x, y). */
const buildButton = (kit, x, y) => [
    kit.box({x, y, w: 22, d: 18, h: 9, color: {color: '#a7a9ab', rough: 0.35, metal: 0.6}}),
    kit.cylinder({
        cx: x + 11,
        cy: y + 9,
        r: 5.5,
        z0: 9,
        z1: 12.5,
        side: {color: '#3d2e27', rough: 0.55},
        top: {color: '#5a463c', rough: 0.5},
        seg: 24
    })
];

/** USB-C receptacle opening to the south edge. */
const buildUsb = (kit, x, y) => {
    const usb = {x, y, w: 56, d: 68, h: 26, z: 0};
    return [
        kit.box({
            ...usb,
            color: {color: '#b8babc', rough: 0.3, metal: 0.85},
            faces: {t: {map: kit.tex.svg('hub-usb-top', 56, 68, USB_TOP, {ppu: 6, base: '#c9cbcd'}), rough: 0.3, metal: 0.7}}
        }),
        kit.sideDecal({
            ...usb,
            face: 's',
            material: {map: kit.tex.svg('hub-usb-front', 56, 26, USB_FRONT, {ppu: 6, base: '#c9cbcd'}), rough: 0.35, metal: 0.5}
        })
    ];
};

/** RJ11 jacks (jackRecord in hub-layout.js) with their colour stripes, in world units. */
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
    copper,
    holePads,
    ledPads,
    modulePads,
    passiveNames,
    passivePads,
    silk,
    viaPad
};
