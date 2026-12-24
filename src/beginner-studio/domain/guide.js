import {buildSensorOptions, buildValueOptions, COMPARE_OPS} from './condition';
import {moduleById} from './modules';
import {partName} from './partCopies';
import {portById} from './ports';

/**
 * The one sentence under Studio's top bar that says what to do now, and the program told as a sentence.
 */

const joined = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

const seconds = n => {
    const s = Math.round(Number(n) * 100) / 100;
    return `${s} second${s === 1 ? '' : 's'}`;
};

/** Every part that needs a cable, with its jack: [{id, moduleId, name, jack}]. */
const cables = connections => (connections || []).map(c => {
    const port = portById(c.portId);
    return port && port.kind !== 'onboard' ?
        {id: c.id, moduleId: c.moduleId, name: partName(c, connections), jack: port.label} :
        null;
}).filter(Boolean);

/** The parts Studio takes from the board itself, but for the radio: [{name, spot}]. */
const onBoard = connections => (connections || []).map(c => {
    const port = portById(c.portId);
    const mod = moduleById(c.moduleId);
    return port && mod && port.kind === 'onboard' && mod.id !== 'ble' && mod.id !== 'cloud' ?
        {name: partName(c, connections), spot: port.label} :
        null;
}).filter(Boolean);

// More parts than this read better as "the picture".
const SPELL_OUT = 4;

const plugSentence = connections => {
    const wires = cables(connections);
    const own = onBoard(connections);
    if (wires.length > SPELL_OUT) {
        return `plug in your ${wires.length} parts where the picture shows them.`;
    }
    if (wires.length) {
        return `plug ${joined(wires.map(w => `the ${w.name} into ${w.jack}`))}.`;
    }
    if (own.length) {
        return `nothing to plug in. The ${own[0].name} is ${own[0].spot} on the board itself.`;
    }
    return 'nothing to plug in. This is built into the board.';
};

const ONCE = {motor_stop: 'the motors stop', cloud_send_now: 'the readings go to Cloud', stop_tone: 'the beep stops',
    rfid_read: 'the board looks for a card', hc05_read: 'the board looks for a Bluetooth message'};

const FADES = {up: 'to bright', down: 'to dark', both: 'to bright and back'};

/** What one block does, as the end of a sentence ("the LED turns on"), or null when it is only plumbing. */
const doing = (block, ctx) => {
    const p = block.params || {};
    const conn = ctx.connections.find(c => c.id === block.cid);
    const mod = conn ? moduleById(conn.moduleId) : null;
    const the = conn ? `the ${partName(conn, ctx.connections)}` : null;
    const follows = id => {
        const value = ctx.values.find(v => v.id === id);
        return value ? `follows the ${value.label}` : null;
    };
    switch (block.type) {
    case 'wait':
        return `it waits ${seconds(p.seconds)}`;
    case 'repeat': {
        const inside = steps(block.children, ctx, 1)[0]; // eslint-disable-line no-use-before-define
        return inside ? `${inside}, ${p.count} times` : null;
    }
    case 'if_then':
        return when(block, ctx); // eslint-disable-line no-use-before-define
    case 'serial_print':
    case 'serial_var':
    case 'print_gas':
    case 'print_soil':
    case 'print_climate':
        return 'the board writes a message';
    case 'cloud_alert':
        return 'your phone gets an alert';
    case 'ble_advertise':
    case 'ble_send':
    case 'hc05_send':
        return 'the board talks over Bluetooth';
    default:
    }
    if (ONCE[block.type]) {
        return ONCE[block.type];
    }
    if (!mod) {
        return null;
    }
    switch (block.type) {
    case 'set_on':
        if (mod.onOffWords) {
            return `the ${mod.name} ${p.on === false ? 'closes' : 'opens'}`;
        }
        return `${the} turns ${p.on === false ? 'off' : 'on'}`;
    case 'set_brightness':
        return `${the} ${follows(p.brightnessVar) || `shines at ${Math.round(((Number(p.brightness) || 0) / 255) * 100)}%`}`;
    case 'blink':
        return `${the} blinks`;
    case 'fade':
        return `${the} fades ${FADES[p.way] || FADES.both}`;
    case 'beep':
    case 'play_tone':
        return `${the} beeps`;
    case 'set_angle':
        return `${the} ${follows(p.angleVar) || `turns to ${Number(p.angle) || 0}°`}`;
    case 'motor_speed':
        return `the motor ${follows(p.speedVar) || 'spins'}`;
    case 'relay_channel':
        return `switch ${p.channel || 1} turns ${p.on === false ? 'off' : 'on'}`;
    case 'relay_all':
        return `every switch turns ${p.on === false ? 'off' : 'on'}`;
    case 'stepper_move':
        return `${the} turns`;
    case 'show_text':
        return `${the} shows “${String(p.text || '').slice(0, 24)}”`;
    case 'show_number': {
        const value = ctx.values.find(v => v.id === p.varName);
        return value ? `${the} shows the ${value.label}` : null;
    }
    default:
        return null;
    }
};

/** The first `limit` things a list of blocks does. "On, wait, off" is told as "turns on for 2 seconds". */
const steps = (blocks, ctx, limit) => {
    const out = [];
    const list = blocks || [];
    for (let i = 0; i < list.length && out.length < limit; i++) {
        const [a, b, c] = [list[i], list[i + 1], list[i + 2]];
        const isOn = x => Boolean(x) && x.type === 'set_on' && x.cid === a.cid;
        const pulse = isOn(a) && isOn(c) && b.type === 'wait' &&
            (a.params || {}).on !== false && (c.params || {}).on === false;
        const text = doing(a, ctx);
        if (text) {
            out.push(pulse ? `${text} for ${seconds((b.params || {}).seconds)}` : text);
        }
        if (pulse) {
            i += 2;
        }
    }
    return out;
};

const when = (block, ctx) => {
    const p = block.params || {};
    const sensor = ctx.sensors.find(s => s.id === p.sensor);
    const then = steps(block.children, ctx, 2);
    if (!sensor || !then.length) {
        return null;
    }
    let test = `the ${sensor.label} ${sensor.phrase}`;
    if (sensor.ai) {
        const answer = sensor.choices.find(c => c.value === p.value);
        test = answer ? `the AI thinks it is ${answer.label}` : null;
    } else if (!sensor.boolean) {
        const op = COMPARE_OPS.find(o => o.value === p.op) || COMPARE_OPS[0];
        test = `the ${sensor.label} ${op.words} ${p.value}${sensor.unit ? ` ${sensor.unit}` : ''}`;
    }
    if (!test) {
        return null;
    }
    const otherwise = steps(block.elseChildren, ctx, 1);
    return `when ${test}, ${then.join(', then ')}${otherwise.length ? `; if not, ${otherwise[0]}` : ''}`;
};

/**
 * The program told as one sentence ("when the Button is pressed, the LED turns on for 0.3 seconds."), or ''
 * when there is nothing to tell yet. Only its first things: this is for finding your way, not a listing.
 */
const programSentence = (program, connections, ai) => {
    const ctx = {
        connections: connections || [],
        sensors: buildSensorOptions(connections, ai),
        values: buildValueOptions(connections)
    };
    const first = steps(program, ctx, 3);
    // An If says enough on its own.
    const told = first.length && first[0].indexOf('when ') === 0 ? first.slice(0, 1) : first.filter(s => s.indexOf('when ') !== 0);
    return told.length ? `${told.join(', then ')}.` : '';
};

/** Does a block, also one inside another, belong to a part that is not on the board? */
const hasLostPart = (blocks, connections) => (blocks || []).some(b =>
    (Boolean(b.cid) && !(connections || []).some(c => c.id === b.cid)) ||
    hasLostPart(b.children, connections) || hasLostPart(b.elseChildren, connections));

export {hasLostPart, cables, onBoard, plugSentence, programSentence};
