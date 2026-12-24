import {telemetryReadings, usedCloudControls} from '../cloudReadings';
import {COMPARE_OPS, VALUE_TOP} from '../condition';
import {uid} from '../ids';
import {moduleById} from '../modules';
import {canRepeat, copyNo, nextCopyNo} from '../partCopies';
import {pickPorts, portById} from '../ports';
import {SILENT_READS, walkBlocks} from '../sensorReads';
import {createBlock} from '../tree';

import {FREE_BLOCKS, PART_BLOCKS} from './blocks';
import {readingsOf, wishPart} from './kit';

/**
 * Checks an answer to a wish and makes a Studio project of it. Nothing in an answer is trusted, whoever
 * wrote it: only known parts, jacks that are free, known blocks and settings a student could choose too.
 */

const MAX_PARTS = 9;
const MAX_BLOCKS = 80;
const MAX_DEPTH = 5;
// A program that never stops for a moment writes Board messages faster than anyone can read.
const REST = 0.1;
const PAUSES = {wait: true, blink: true, fade: true, beep: true};

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const listOf = v => (Array.isArray(v) ? v : []);
const plain = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
    .slice(0, max);

/** The JSON in what an AI wrote, also between ``` marks, or null. */
const readAnswer = text => {
    const t = String(text || '');
    const from = t.indexOf('{');
    const to = t.lastIndexOf('}');
    if (from === -1 || to < from) {
        return null;
    }
    try {
        const data = JSON.parse(t.slice(from, to + 1));
        return isObject(data) ? data : null;
    } catch (err) {
        return null;
    }
};

/** Plugs in the parts. The ones the student already has (`keep`: {id: connection}) stay in their jacks. */
const plugIn = (parts, keep, problems) => {
    // No prototype: an id such as "constructor" is not in it.
    const byId = Object.create(null);
    const taken = {};
    const all = Object.keys(keep).map(id => keep[id]);
    const fresh = [];
    if (parts.length > MAX_PARTS) {
        problems.push(`There are too many parts: at most ${MAX_PARTS}.`);
    }
    parts.slice(0, MAX_PARTS).forEach(p => {
        const id = isObject(p) ? plain(p.id, 40) : '';
        const mod = isObject(p) ? wishPart(p.part) : null;
        if (!id || !mod) {
            problems.push(`The kit has no part "${plain(isObject(p) ? p.part : p, 40)}".`);
            return;
        }
        if (byId[id] || fresh.some(f => f.id === id)) {
            problems.push(`Two parts have the id "${id}".`);
            return;
        }
        if (keep[id] && keep[id].moduleId === mod.id) {
            byId[id] = keep[id];
            taken[keep[id].portId] = true;
            return;
        }
        fresh.push({id, mod});
    });
    const kinds = Object.keys(byId).map(id => byId[id].moduleId).concat(fresh.map(f => f.mod.id));
    if (kinds.indexOf('cloud') !== -1 && kinds.indexOf('ble') !== -1) {
        problems.push('cloud and ble cannot run together: use only one of them.');
        return byId;
    }
    pickPorts(fresh.map(f => f.mod), taken).forEach((portId, i) => {
        const {id, mod} = fresh[i];
        const others = Object.keys(byId).map(key => byId[key]);
        if (!canRepeat(mod) && others.some(c => c.moduleId === mod.id)) {
            problems.push(`The board can have only one ${mod.id}.`);
            return;
        }
        if (!portId) {
            problems.push(`No jack is left for "${id}" (${mod.id}). Use fewer parts.`);
            return;
        }
        const conn = {id: uid('conn'), moduleId: mod.id, portId, pin: portById(portId).pin};
        const n = nextCopyNo(all, mod.id);
        if (n > 1) {
            conn.n = n;
        }
        all.push(conn);
        byId[id] = conn;
    });
    return byId;
};

/** Does anything reach the phone, or come from it? */
const usesCloud = (connections, program) => {
    let used = usedCloudControls(program).length > 0 || telemetryReadings(connections, program).length > 0;
    walkBlocks(program, b => {
        used = used || b.type === 'cloud_alert';
    });
    return used;
};

/**
 * @param {object} answer {can, say, name, parts, program} as kit.js describes it
 * @param {object} [keep] {id: connection} of the parts that are on the board already
 * @returns {{problems: Array<string>}|{no: string}|{connections, program, name, say}} problems are for the
 *   one who answered; `no` is why it cannot be built
 */
const projectFrom = (answer, keep = {}) => {
    if (!isObject(answer)) {
        return {problems: ['The answer is not one JSON object.']};
    }
    const say = plain(answer.say, 400);
    if (answer.can === false) {
        return {no: say || 'This kit cannot do that.'};
    }
    const problems = [];
    const byId = plugIn(listOf(answer.parts), keep, problems);
    const used = {};
    let count = 0;
    let pauses = false;

    /** The reading that "dht1.humidity" stands for, or null. */
    const reading = (ref, where) => {
        const [id, name] = plain(ref, 60).split('.');
        const conn = byId[id];
        const values = conn ? readingsOf(conn) : [];
        const value = name ? values.find(v => v.base === name) : values[0];
        if (!value) {
            problems.push(`"${plain(ref, 60)}" in ${where} is not a reading of a sensor in "parts".`);
            return null;
        }
        used[conn.id] = true;
        return value;
    };

    const settings = (b, fields, name) => {
        const out = {};
        fields.forEach(f => {
            const given = b[f.key];
            const to = f.to || f.key;
            if (f.kind === 'value') {
                const value = reading(given, name);
                out[to] = value ? value.name : '';
            } else if (f.kind === 'bool') {
                out[to] = typeof given === 'boolean' ? given : f.fallback;
            } else if (f.kind === 'choice') {
                out[to] = f.of.indexOf(given) === -1 ? f.fallback : given;
            } else if (f.kind === 'text') {
                out[to] = plain(given, f.max) || f.fallback;
            } else {
                const n = Number.isFinite(given) ? Math.min(f.max, Math.max(f.min, given)) : f.fallback;
                out[to] = f.kind === 'seconds' ? Math.round(n * 1000) : n;
                // Some answers put the reading where the number goes.
                const follow = f.follow && (b.follow || (typeof given === 'string' ? given : ''));
                if (follow) {
                    const value = reading(follow, name);
                    if (value && !VALUE_TOP[value.base]) {
                        problems.push(`${name} cannot follow "${plain(follow, 60)}": it has no fixed top. Use an if.`);
                    } else if (value) {
                        out[f.follow] = value.name;
                    }
                }
            }
        });
        return out;
    };

    const condition = b => {
        const value = reading(b.of, 'if');
        if (!value) {
            return null;
        }
        if (value.yesNo) {
            return {params: {sensor: value.name, op: 'is', value: 0}, turned: b.is === false};
        }
        if (!COMPARE_OPS.some(o => o.value === b.op) || !Number.isFinite(b.number)) {
            problems.push(`The if on "${plain(b.of, 60)}" needs "op" and "number".`);
            return null;
        }
        return {params: {sensor: value.name, op: b.op, value: b.number}, turned: false};
    };

    const lane = (list, depth) => listOf(list).map(b => {
        count++;
        if (!isObject(b) || count > MAX_BLOCKS || depth > MAX_DEPTH) {
            return null;
        }
        const name = plain(b.do, 40);
        pauses = pauses || Boolean(PAUSES[name]);
        if (name === 'if') {
            const test = condition(b);
            const [then, other] = [lane(b.then, depth + 1), lane(b.else, depth + 1)];
            return test ? createBlock('if_then', {
                params: test.params,
                children: test.turned ? other : then,
                elseChildren: test.turned ? then : other
            }) : null;
        }
        const free = Object.prototype.hasOwnProperty.call(FREE_BLOCKS, name) ? FREE_BLOCKS[name] : null;
        if (free) {
            const params = settings(b, free.fields, name);
            if (name === 'repeat') {
                params.count = Math.round(params.count);
            }
            return createBlock(free.type, {params, children: name === 'repeat' ? lane(b.then, depth + 1) : []});
        }
        const conn = byId[plain(b.part, 40)];
        const mod = conn ? moduleById(conn.moduleId) : null;
        const action = mod && mod.actions.find(a => a.type === name);
        if (!action || !Object.prototype.hasOwnProperty.call(PART_BLOCKS, name)) {
            problems.push(mod ?
                `${mod.id} has no block "${name}".` :
                `The block "${name}" needs a part from "parts", not "${plain(b.part, 40)}".`);
            return null;
        }
        used[conn.id] = true;
        return createBlock(name, {cid: conn.id, params: Object.assign({}, action.params, settings(b, PART_BLOCKS[name], name))});
    }).filter(Boolean);

    const program = lane(answer.program, 1);
    if (count > MAX_BLOCKS) {
        problems.push(`The program is too long: at most ${MAX_BLOCKS} blocks.`);
    }
    // A part without a block is only in the way. One the student plugged in stays, and Cloud sends by itself.
    const mine = Object.keys(keep).map(id => keep[id].id);
    const connections = Object.keys(byId).map(id => byId[id])
        .filter(c => used[c.id] || c.moduleId === 'cloud' || mine.indexOf(c.id) !== -1);
    if (!problems.length && !program.length) {
        problems.push('The program is empty.');
    }
    // It would say "from your phone", and the phone page would be empty.
    if (!problems.length && connections.some(c => c.moduleId === 'cloud' && mine.indexOf(c.id) === -1) && !usesCloud(connections, program)) {
        problems.push('The part cloud does nothing: use one of its readings, cloud_alert, or a sensor whose reading the phone shows.');
    }
    if (problems.length) {
        return {problems: problems.filter((p, i) => problems.indexOf(p) === i).slice(0, 8)};
    }
    return {
        connections,
        program: pauses ? program : program.concat([createBlock('wait', {params: {seconds: REST}})]),
        name: plain(answer.name, 40) || 'My Wish',
        say
    };
};

const ANSWER_NAMES = Object.keys(FREE_BLOCKS).reduce((names, key) => Object.assign(names, {[FREE_BLOCKS[key].type]: key}), {});

/**
 * The open project in the words of an answer, so that a wish can change it.
 * @param {Array} connections wired parts
 * @param {Array} program blocks
 * @returns {?{parts: Array, program: Array, keep: object}} null when it has something a wish cannot build
 */
const describeProject = (connections, program) => {
    const keep = Object.create(null);
    const refs = Object.create(null);
    const ids = Object.create(null);
    let whole = true;
    (connections || []).forEach(c => {
        if (!wishPart(c.moduleId)) {
            whole = false;
            return;
        }
        const id = `${c.moduleId}${copyNo(c)}`;
        keep[id] = c;
        ids[c.id] = id;
        readingsOf(c).forEach((v, i, all) => {
            refs[v.name] = all.length > 1 ? `${id}.${v.base}` : id;
        });
    });
    const ref = name => {
        whole = whole && Boolean(refs[name]);
        return refs[name];
    };
    const told = (b, fields) => {
        const p = b.params || {};
        const out = {};
        fields.forEach(f => {
            const v = p[f.to || f.key];
            if (f.follow && p[f.follow]) {
                out.follow = ref(p[f.follow]);
            } else if (f.kind === 'value') {
                out[f.key] = ref(v);
            } else if (typeof v !== 'undefined') {
                out[f.key] = f.kind === 'seconds' ? v / 1000 : v;
            }
        });
        return out;
    };
    const lane = list => (list || []).filter(b => SILENT_READS.indexOf(b.type) === -1).map(b => {
        const p = b.params || {};
        if (b.type === 'if_then') {
            const test = p.op === 'is' ? {is: true} : {op: p.op, number: Number(p.value)};
            return Object.assign({do: 'if', of: ref(p.sensor)}, test, {then: lane(b.children), else: lane(b.elseChildren)});
        }
        const free = ANSWER_NAMES[b.type];
        if (free) {
            return Object.assign({do: free}, told(b, FREE_BLOCKS[free].fields), free === 'repeat' ? {then: lane(b.children)} : null);
        }
        if (!PART_BLOCKS[b.type] || !ids[b.cid]) {
            whole = false;
            return null;
        }
        return Object.assign({do: b.type, part: ids[b.cid]}, told(b, PART_BLOCKS[b.type]));
    });
    const blocks = lane(program);
    return whole ? {parts: Object.keys(keep).map(id => ({id, part: keep[id].moduleId})), program: blocks, keep} : null;
};

export {describeProject, projectFrom, readAnswer};
