import {pathD} from '../../../module-test/components/jack-layout.js';

import board from './board';
import {BOARD, PORTS} from './ports';

/**
 * The board's live parts for the studio views. Hub units are the artwork's own (y down, multiply by
 * HUB_SCALE for world units); world units are relative to BOARD.
 */

const {scale: HUB_SCALE, traces: HUB_TRACES} = board.drawing;

/** The jacks with copper on the drawing. */
const TRACED = PORTS.filter(port => HUB_TRACES[port.id]);

/** Copper traces per jack, as SVG paths in hub units (reverse runs ESP32 → jack). */
const TRACES = TRACED.map(port => ({
    id: port.id,
    lines: HUB_TRACES[port.id].map(line => ({d: pathD(line), reverse: pathD(line.slice().reverse())}))
}));

/** portId → traces as world-unit polylines (the 3D view's live copper). */
const TRACE_POINTS = TRACED.reduce((all, port) => {
    all[port.id] = HUB_TRACES[port.id].map(line => line.map(([x, y]) => [
        BOARD.x + (x * HUB_SCALE),
        BOARD.y + (y * HUB_SCALE)
    ]));
    return all;
}, {});

/**
 * Status LEDs in hub units: power is always on, activity blinks while modules are plugged in, heartbeat
 * pulses, and part lights up while its port is used.
 */
const LEDS = board.drawing.leds;

/** World-space area (board, jacks and default module spots) both build views frame. */
const SCENE = board.drawing.scene;

export {
    SCENE,
    HUB_SCALE,
    TRACES,
    TRACE_POINTS,
    LEDS
};
