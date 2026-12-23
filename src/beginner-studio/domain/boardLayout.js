import {pathD} from '../../../module-test/components/hub-layout.js';

import {activeBoard, oncePerBoard} from './boards';

/**
 * The live parts of the open project's board for the studio views. Hub units are the artwork's own
 * (y down, multiply by boardScale() for world units); world units are relative to the board's corner.
 */

const boardScale = () => activeBoard().drawing.scale;

// Status LEDs in hub units: power is always on, activity blinks while modules are plugged in, heartbeat pulses.
const boardLeds = () => activeBoard().drawing.leds;

// World-space area (board, jacks and default module spots) both build views frame.
const boardScene = () => activeBoard().drawing.scene;

// The studio ports that have copper on the drawing.
const tracedPorts = ({ports, drawing}) => ports.filter(port => port.hub && drawing.traces[port.hub]);

// Copper traces per studio port, as SVG paths in hub units (reverse runs ESP32 → jack).
const boardTraces = oncePerBoard(board => tracedPorts(board).map(port => ({
    id: port.id,
    lines: board.drawing.traces[port.hub].map(line => ({d: pathD(line), reverse: pathD(line.slice().reverse())}))
})));

// portId → traces as world-unit polylines (the 3D view's live copper).
const tracePoints = oncePerBoard(board => tracedPorts(board).reduce((all, port) => {
    all[port.id] = board.drawing.traces[port.hub].map(line => line.map(([x, y]) => [
        x * board.drawing.scale,
        y * board.drawing.scale
    ]));
    return all;
}, {}));

export {
    boardLeds,
    boardScale,
    boardScene,
    boardTraces,
    tracePoints
};
