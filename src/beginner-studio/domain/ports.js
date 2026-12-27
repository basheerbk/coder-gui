/**
 * The board's jacks: what fits where, where Studio plugs a part in by itself and where each jack is
 * on screen. The jacks themselves, and the words about them, are in board.js.
 */

import board from './board';
import {MODULES, moduleById} from './modules';

const PORTS = board.ports;

/** The board's outline in world units; jacks overhang its edges. */
const BOARD = {
    x: 0,
    y: 0,
    w: board.drawing.size.w * board.drawing.scale,
    h: board.drawing.size.h * board.drawing.scale,
    r: board.drawing.size.r * board.drawing.scale
};
/** A module's RJ11 socket (and the old flat jack): 30 deep × 36 across. */
const JACK = {w: 30, h: 36};
const CARD = {w: 112, h: 38};
const STUB = 56;
const DEPTH = {x: 3, y: 10};

const extrudeFaces = (x, y, w, h, dx = DEPTH.x, dy = DEPTH.y) => ({
    bottom: `M ${x} ${y + h} L ${x + w} ${y + h} L ${x + w + dx} ${y + h + dy} L ${x + dx} ${y + h + dy} Z`,
    right: `M ${x + w} ${y} L ${x + w + dx} ${y + dy} L ${x + w + dx} ${y + h + dy} L ${x + w} ${y + h} Z`
});

const portById = id => PORTS.find(p => p.id === id) || null;

// Does this part work with the board?
const boardHasPart = moduleDef => Boolean(moduleDef) && board.parts.indexOf(moduleDef.id) !== -1;

/**
 * Where a part that is only on the board itself is: the radio, for Bluetooth and Cloud.
 * @param {object} moduleDef a part
 * @returns {string|null} port id, or null for a part that plugs into a jack
 */
const builtInPort = moduleDef => (moduleDef && moduleDef.onboard ? 'ONBOARD' : null);

/**
 * The board's own one of a part that plugs into a jack: the USR light for the LED, BOOT for the button.
 * @param {object} moduleDef a part
 * @returns {string|null} port id, or null when the board has none
 */
const ownPort = moduleDef => (moduleDef && board.builtIn[moduleDef.id]) || null;

const neededKind = moduleDef => {
    if (!moduleDef) {
        return null;
    }
    if (builtInPort(moduleDef)) {
        return 'onboard';
    }
    if (moduleDef.id === 'hc05') {
        return 'uart';
    }
    if (moduleDef.i2c || moduleDef.id === 'oled' || moduleDef.id === 'pulse') {
        return 'i2c';
    }
    if (moduleDef.id === 'l293d' || moduleDef.id === 'dc' || moduleDef.id === 'relay4') {
        return 'motor';
    }
    if (moduleDef.id === 'stepper') {
        return 'stepper';
    }
    if (moduleDef.id === 'rfid') {
        return 'spi';
    }
    if (moduleDef.id === 'ultra') {
        return 'ultra';
    }
    if (moduleDef.signal === 'analog') {
        return 'analog';
    }
    return 'digital';
};

const isPortCompatible = (port, moduleDef) => {
    if (!port || !boardHasPart(moduleDef)) {
        return false;
    }
    const home = builtInPort(moduleDef);
    if (home) {
        return port.id === home;
    }
    return port.id === ownPort(moduleDef) || port.takes.indexOf(neededKind(moduleDef)) !== -1;
};

/** Is there a part for this jack yet? */
const portHasParts = port => MODULES.some(mod => isPortCompatible(port, mod));

const compatibilityHint = (port, moduleDef) => {
    if (!port) {
        return 'Unknown port';
    }
    if (!moduleDef) {
        return port.about;
    }
    if (!boardHasPart(moduleDef)) {
        return `${moduleDef.name} does not work with this board`;
    }
    const need = neededKind(moduleDef);
    if (need === 'onboard') {
        return `${moduleDef.name} is built into the board, so it needs no cable`;
    }
    const own = portById(ownPort(moduleDef));
    return `${board.goesInto[need](moduleDef.name)}${own ? `, or use ${own.label} on the board` : ''}`;
};

// The jacks Studio tries for a part, best first. The board's own light and button come last.
const jackOrder = moduleDef => {
    const home = builtInPort(moduleDef);
    const order = home ?
        [home] :
        (board.prefer[moduleDef.id] || board.prefer[neededKind(moduleDef)] || []).concat(ownPort(moduleDef) || []);
    return order.filter(id => isPortCompatible(portById(id), moduleDef));
};

const pickPortForModule = (moduleDef, usedIds) => {
    const used = usedIds || {};
    const order = jackOrder(moduleDef);
    const free = order.find(id => !used[id]);
    if (free) {
        return free;
    }
    // I2C is a bus: with no jack left, share the first one.
    return (neededKind(moduleDef) === 'i2c' && order[0]) || null;
};

/**
 * A jack for each part of a project. The LED and the button choose last: the board has its own, so they
 * never keep another part out of a jack.
 * @param {Array<object|null>} mods parts; null for one Studio does not know
 * @param {object} [usedIds] {port id: true} for the jacks that are taken
 * @returns {Array<string|null>} port id for each part, null when no jack is left for it
 */
const pickPorts = (mods, usedIds) => {
    const used = Object.assign({}, usedIds);
    const picked = mods.map(() => null);
    [false, true].forEach(own => mods.forEach((mod, i) => {
        if (mod && Boolean(ownPort(mod)) === own) {
            picked[i] = pickPortForModule(mod, used);
            used[picked[i]] = true;
        }
    }));
    return picked;
};

// The name of the jack Studio would use first for this part ("I2C1" for the OLED screen).
const usualJack = moduleDef => {
    const port = portById(jackOrder(moduleDef)[0]);
    return port ? port.label : '';
};

/** Where a card for a plug leaving (x, y) towards `side` goes. */
const cardSpot = (x, y, side) => {
    if (side === 'top') {
        return {cardX: x - (CARD.w / 2), cardY: y - STUB - CARD.h};
    }
    if (side === 'bottom') {
        return {cardX: x - (CARD.w / 2), cardY: y + STUB};
    }
    if (side === 'left') {
        return {cardX: x - STUB - CARD.w, cardY: y - (CARD.h / 2)};
    }
    return {cardX: x + STUB, cardY: y - (CARD.h / 2)};
};

const positionOf = port => {
    const {jacks, spots, scale} = board.drawing;
    const jack = jacks.find(j => j.id === port.id);
    if (!jack) {
        // Built into the board: its card hangs below the board, with no cable
        const spot = spots[port.id];
        const footprint = {
            x: BOARD.x + (spot.x * scale),
            y: BOARD.y + (spot.y * scale),
            w: spot.w * scale,
            d: spot.d * scale
        };
        const cableX = BOARD.x + (spot.cardX * scale);
        const cableY = BOARD.y + BOARD.h;
        return {
            x: footprint.x,
            y: footprint.y,
            footprint,
            h: spot.h * scale,
            D: footprint.d,
            Wd: footprint.w,
            cableX,
            cableY,
            ...cardSpot(cableX, cableY, 'bottom')
        };
    }
    const fp = jack.footprint;
    const footprint = {x: BOARD.x + fp.x, y: BOARD.y + fp.y, w: fp.w, d: fp.d};
    const cableX = BOARD.x + jack.pos.x;
    const cableY = BOARD.y + jack.pos.y;
    return {
        x: footprint.x,
        y: footprint.y,
        footprint,
        D: jack.jack.D,
        Wd: jack.jack.Wd,
        open: jack.open,
        cableX,
        cableY,
        ...cardSpot(cableX, cableY, port.side)
    };
};

const POSITIONS = PORTS.reduce((all, port) => Object.assign(all, {[port.id]: positionOf(port)}), {});

/**
 * Jack geometry in world units: footprint {x, y, w, d} (x, y repeat its corner), D deep × Wd
 * across, open (W/E/N/S), the mouth cableX/Y where cables plug in and the default card corner. For
 * the board's own parts the footprint is the part, h tall.
 * @param {object} port a jack
 * @returns {object} where it is
 */
const portPosition = port => POSITIONS[port.id];

/** Cable attach point on a module card at (cardX, cardY) for a given port side. */
const cardCablePoint = (cardX, cardY, side) => {
    if (side === 'top') {
        return {x: cardX + (CARD.w / 2), y: cardY + CARD.h};
    }
    if (side === 'bottom') {
        return {x: cardX + (CARD.w / 2), y: cardY};
    }
    if (side === 'left') {
        return {x: cardX + CARD.w, y: cardY + (CARD.h / 2)};
    }
    return {x: cardX, y: cardY + (CARD.h / 2)};
};

const sharesI2cBus = (port, moduleDef) => Boolean(
    moduleDef &&
    port.kind === 'i2c' &&
    (moduleDef.i2c || moduleDef.id === 'oled' || moduleDef.id === 'pulse')
);

/** How a jack should look while `selectedDef` (or nothing) is picked in the shelf. */
const portUiState = (port, usedPorts, selectedDef) => {
    const conn = usedPorts[port.id];
    const shareI2c = sharesI2cBus(port, selectedDef);
    const fits = isPortCompatible(port, selectedDef);
    return {
        occupied: Boolean(conn) && !shareI2c,
        compatible: fits && (!conn || shareI2c),
        dimmed: Boolean(selectedDef) && !fits,
        shareI2c
    };
};

const usedPortMap = connections => {
    const map = {};
    connections.forEach(c => {
        map[c.portId] = c;
    });
    return map;
};

/** portId → {dir, color} for every plugged jack; drives trace pulses and the activity LED. */
const portLinks = (connections, K) => {
    const map = {};
    connections.forEach(c => {
        const port = portById(c.portId);
        const def = moduleById(c.moduleId);
        if (port) {
            map[port.id] = {
                dir: def && def.dir === 'in' ? 'in' : 'out',
                color: port.signal === 'analog' ? K.analog : K.digital
            };
        }
    });
    return map;
};

const portColor = (port, K) => {
    if (port.kind === 'analog') {
        return K.analog;
    }
    if (port.kind === 'i2c' || port.kind === 'onboard') {
        return K.cyan;
    }
    if (port.kind === 'motor') {
        return K.orange;
    }
    return K.digital;
};

export {
    PORTS,
    BOARD,
    JACK,
    CARD,
    STUB,
    DEPTH,
    extrudeFaces,
    portById,
    boardHasPart,
    builtInPort,
    neededKind,
    isPortCompatible,
    portHasParts,
    compatibilityHint,
    pickPortForModule,
    pickPorts,
    usualJack,
    portPosition,
    cardCablePoint,
    portUiState,
    usedPortMap,
    portLinks,
    portColor
};
