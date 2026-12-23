/**
 * The jacks of the open project's board: what fits where, where Studio plugs a part in by itself
 * and where each jack is on screen. The jacks themselves, and every rule or word that differs
 * between boards, are in domain/boards.
 *
 * The rule functions take the board as an optional last argument; it is the open project's when
 * left out.
 */

import {activeBoard, oncePerBoard} from './boards';
import {moduleById} from './modules';

/** A module's RJ11 socket (and the old flat jack): 30 deep × 36 across. */
const JACK = {w: 30, h: 36};
const CARD = {w: 112, h: 38};
const STUB = 56;
const DEPTH = {x: 3, y: 10};

const extrudeFaces = (x, y, w, h, dx = DEPTH.x, dy = DEPTH.y) => ({
    bottom: `M ${x} ${y + h} L ${x + w} ${y + h} L ${x + w + dx} ${y + h + dy} L ${x + dx} ${y + h + dy} Z`,
    right: `M ${x + w} ${y} L ${x + w + dx} ${y + dy} L ${x + w + dx} ${y + h + dy} L ${x + w} ${y + h} Z`
});

const boardPorts = (board = activeBoard()) => board.ports;

const portById = (id, board = activeBoard()) => {
    const today = board.aliases[id] || id;
    return board.ports.find(p => p.id === today) || null;
};

// Does this part work with the board?
const boardHasPart = (moduleDef, board = activeBoard()) =>
    Boolean(moduleDef) && board.parts.indexOf(moduleDef.id) !== -1;

/**
 * Where a part that is on the board itself is: the radio for Bluetooth and Cloud, and what each board
 * adds (the ESP32-S3's LED is its USR light).
 * @param {object} moduleDef a part
 * @param {object} [board] a board
 * @returns {string|null} port id, or null for a part that plugs into a jack
 */
const builtInPort = (moduleDef, board = activeBoard()) => {
    if (!moduleDef) {
        return null;
    }
    return moduleDef.onboard ? 'ONBOARD' : (board.builtIn[moduleDef.id] || null);
};

const neededKind = (moduleDef, board = activeBoard()) => {
    if (!moduleDef) {
        return null;
    }
    if (builtInPort(moduleDef, board)) {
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

const isPortBlockedByConflicts = (portId, usedIds, board = activeBoard()) => {
    const used = usedIds || {};
    const rivals = board.conflicts[portId] || [];
    return rivals.some(id => used[id]);
};

// Does WiFi switch this jack off while Cloud is on?
const isCloudOffJack = (portId, board = activeBoard()) => board.cloudOff.jacks.indexOf(portId) !== -1;

const isPortCompatible = (port, moduleDef, usedIds, cloudActive, board = activeBoard()) => {
    if (!port || !boardHasPart(moduleDef, board)) {
        return false;
    }
    if (cloudActive && isCloudOffJack(port.id, board)) {
        return false;
    }
    if (isPortBlockedByConflicts(port.id, usedIds, board)) {
        return false;
    }
    const home = builtInPort(moduleDef, board);
    return home ? port.id === home : port.takes.indexOf(neededKind(moduleDef, board)) !== -1;
};

// Can this part go anywhere at all while Cloud is on (ignoring what is already plugged)?
const fitsWithCloud = (moduleDef, board = activeBoard()) =>
    board.ports.some(port => isPortCompatible(port, moduleDef, {}, true, board));

// Why a part that does not fit while Cloud is on cannot be used now.
const cloudOffHint = (moduleDef, board = activeBoard()) =>
    `${moduleDef.name} needs ${board.cloudOff.words}, which are off while Cloud is on`;

const compatibilityHint = (port, moduleDef, cloudActive, board = activeBoard()) => {
    if (!port) {
        return 'Unknown port';
    }
    if (cloudActive && isCloudOffJack(port.id, board)) {
        return `${board.cloudOff.words} are off while Cloud is on (WiFi needs them)`;
    }
    if (!moduleDef) {
        return port.about;
    }
    if (!boardHasPart(moduleDef, board)) {
        return `${moduleDef.name} does not work with this board`;
    }
    const need = neededKind(moduleDef, board);
    if (need === 'onboard') {
        return `${moduleDef.name} is built into the board, so it needs no cable`;
    }
    if (cloudActive && !fitsWithCloud(moduleDef, board)) {
        return cloudOffHint(moduleDef, board);
    }
    if (board.goesInto[need]) {
        return board.goesInto[need](moduleDef.name);
    }
    return port.refuses || `${port.label} is for buttons, lights, motors and more`;
};

// The jacks Studio tries for a part, best first.
const jackOrder = (moduleDef, board) => {
    const home = builtInPort(moduleDef, board);
    return home ? [home] : (board.prefer[moduleDef.id] || board.prefer[neededKind(moduleDef, board)] || []);
};

const pickPortForModule = (moduleDef, usedIds, cloudActive, board = activeBoard()) => {
    const used = usedIds || {};
    const order = jackOrder(moduleDef, board);
    const fits = id => isPortCompatible(portById(id, board), moduleDef, used, cloudActive, board);
    const free = order.find(id => !used[id] && fits(id));
    if (free || neededKind(moduleDef, board) !== 'i2c') {
        return free;
    }
    // I2C is a bus: with no jack left, share the first one.
    return fits(order[0]) ? order[0] : null;
};

// The name of the jack Studio would use first for this part ("I2C" for the OLED screen).
const usualJack = (moduleDef, board = activeBoard()) => {
    const port = portById(jackOrder(moduleDef, board)[0], board);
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

// Jack geometry in world units: see portPosition.
const positionOf = (port, {drawing}, outline) => {
    const hub = drawing.jacks.find(jack => jack.id === port.hub);
    if (!hub) {
        // Built into the board: its card hangs below the board, with no cable
        const spot = drawing.spots[port.id];
        const footprint = {
            x: outline.x + (spot.x * drawing.scale),
            y: outline.y + (spot.y * drawing.scale),
            w: spot.w * drawing.scale,
            d: spot.d * drawing.scale
        };
        const cableX = outline.x + (spot.cardX * drawing.scale);
        const cableY = outline.y + outline.h;
        return {
            x: footprint.x,
            y: footprint.y,
            footprint,
            h: spot.h * drawing.scale,
            D: footprint.d,
            Wd: footprint.w,
            cableX,
            cableY,
            ...cardSpot(cableX, cableY, 'bottom')
        };
    }
    const fp = hub.footprint;
    const footprint = {x: outline.x + fp.x, y: outline.y + fp.y, w: fp.w, d: fp.d};
    const cableX = outline.x + hub.pos.x;
    const cableY = outline.y + hub.pos.y;
    return {
        x: footprint.x,
        y: footprint.y,
        footprint,
        D: hub.jack.D,
        Wd: hub.jack.Wd,
        open: hub.open,
        cableX,
        cableY,
        ...cardSpot(cableX, cableY, port.side)
    };
};

// Everything measured from a board's drawing, in world units.
const geometry = oncePerBoard(board => {
    const {size, scale, jacks} = board.drawing;
    const outline = {x: 0, y: 0, w: size.w * scale, h: size.h * scale};
    const positions = {};
    board.ports.forEach(port => {
        positions[port.id] = positionOf(port, board, outline);
    });
    const spare = jacks
        .filter(jack => !board.ports.some(port => port.hub === jack.id))
        .map(jack => ({
            id: jack.id,
            side: jack.side,
            open: jack.open,
            footprint: {
                x: outline.x + jack.footprint.x,
                y: outline.y + jack.footprint.y,
                w: jack.footprint.w,
                d: jack.footprint.d
            },
            D: jack.jack.D,
            Wd: jack.jack.Wd
        }));
    return {outline, positions, spare};
});

// The board's outline {x, y, w, h}; jacks overhang its edges.
const boardOutline = () => geometry().outline;

// Jacks on the drawing with no studio port (drawn, never used).
const spareJacks = () => geometry().spare;

// Jack geometry in world units: footprint {x, y, w, d} (x, y repeat its corner), D deep × Wd
// across, open (W/E/N/S), the mouth cableX/Y where cables plug in and the default card corner. For
// the board's own parts the footprint is the part, h tall.
const portPosition = port => geometry().positions[port.id];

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

/** Is the Cloud part plugged in, given a portId → connection map from usedPortMap? */
const cloudActiveIn = usedPorts => {
    const onboard = usedPorts && usedPorts.ONBOARD;
    const def = onboard && typeof onboard === 'object' ? moduleById(onboard.moduleId) : null;
    return Boolean(def && def.id === 'cloud');
};

/** How a jack should look while `selectedDef` (or nothing) is picked in the shelf. */
const portUiState = (port, usedPorts, selectedDef) => {
    const conn = usedPorts[port.id];
    const cloudActive = cloudActiveIn(usedPorts);
    const cloudLocked = cloudActive && isCloudOffJack(port.id);
    const shareI2c = sharesI2cBus(port, selectedDef);
    const fits = Boolean(selectedDef) && isPortCompatible(port, selectedDef, usedPorts, cloudActive);
    const compatible = fits && (!conn || shareI2c);
    return {
        occupied: Boolean(conn) && !shareI2c,
        compatible,
        dimmed: cloudLocked || (Boolean(selectedDef) && !fits),
        shareI2c,
        cloudLocked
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
    if (port.kind === 'stepper') {
        return K.dim;
    }
    if (port.kind === 'spi') {
        return K.purple;
    }
    return K.digital;
};

export {
    boardPorts,
    boardHasPart,
    cloudActiveIn,
    cloudOffHint,
    fitsWithCloud,
    isCloudOffJack,
    boardOutline,
    JACK,
    builtInPort,
    spareJacks,
    CARD,
    STUB,
    DEPTH,
    extrudeFaces,
    portById,
    neededKind,
    isPortBlockedByConflicts,
    isPortCompatible,
    compatibilityHint,
    pickPortForModule,
    usualJack,
    portPosition,
    cardCablePoint,
    portUiState,
    usedPortMap,
    portLinks,
    portColor
};
