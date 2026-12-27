/**
 * Edge AI on the board: the Python lines Beginner Studio writes into main.py and the recorder, and
 * the model file Upload puts on the board. The board side is tbai.py (firmware/micropython/tbai.py),
 * which captures the examples and names them with the same k-nearest-neighbours steps as knn.js.
 */
import {moduleById} from '../modules';
import {copyVar} from '../partCopies';
import {varsUsedBy, walkBlocks} from '../sensorReads';

import {cameraKey} from './cameraLink';
import {AI_VAR, NOTHING, UNSURE, aiProblem, aiSignature, featureCount, kindProblem, sensorInputs} from './aiKinds';
import {trainModel} from './knn';
import {lookOf, placesOf} from './looks';

const AI_MODEL_PATH = '/ai_model.bin';
// tbai.NOTHING and tbai.NOT_SURE.
const PY_NOTHING = 0;
const PY_NOT_SURE = 9;

// tbai.HEAD: magic, version, k, features, examples, things, pad, limit (16 bytes, little-endian).
const MODEL_MAGIC = 'TBAI';
const MODEL_VERSION = 1;
const HEAD_SIZE = 16;

// Parts with an on/off output: detected() is True when they notice something.
const DETECTORS = {ir: true, pir: true, reed: true, ldr: true, flame: true};

const pyStr = text => JSON.stringify(String(text));

// The Python name of a wired part, as pycodegen.js writes it (copies get a number).
const partVar = conn => copyVar(moduleById(conn.moduleId).id, conn);

const anyBlock = (program, test) => {
    let found = false;
    walkBlocks(program, block => {
        found = found || test(block);
    });
    return found;
};

/** Does an If block ask the AI what it is? */
const asksAi = program => anyBlock(program, b => b.type === 'if_then' && Boolean(b.params) && b.params.sensor === AI_VAR);

/**
 * @param {Array} program block tree
 * @param {object} [ai] project AI
 * @returns {boolean} true when the program asks the AI, or follows where the camera sees something
 */
const usesAi = (program, ai) => {
    const places = placesOf(ai).map(p => p.id);
    return asksAi(program) || anyBlock(program, b => varsUsedBy(b).some(name => places.indexOf(name) !== -1));
};

// One look at a reading for the Sensors AI, into v[i] (inside def _ai_read(v):).
const readLines = (input, i, looked) => {
    const {mod, conn} = input;
    const obj = partVar(conn);
    const set = expr => [`    v[${i}] = ${expr}`];
    if (mod.id === 'dht') {
        // Keeps the last good value when the DHT11 cannot answer right now.
        const call = input.kind === 'humidity' ? 'humidity' : 'temperature';
        return [`    _r = ${obj}.${call}()`, '    if _r >= 0:', `        v[${i}] = _r`];
    }
    if (mod.id === 'ultra') {
        // No echo means nothing within 4 m.
        return [`    _d = ${obj}.cm()`, `    v[${i}] = 400 if _d < 0 else _d`];
    }
    if (mod.id === 'soil') {
        return [`    _p = ${obj}.percent()`, `    v[${i}] = 0 if _p < 0 else _p`];
    }
    if (mod.id === 'mic') {
        return set(`tbai.span(${obj})`);
    }
    if (mod.id === 'mpu6050') {
        const lines = [];
        if (!looked[conn.id]) {
            looked[conn.id] = true;
            lines.push(`    _tilt, _shake = ${obj}.read()`);
        }
        return lines.concat(set(input.base === 'shakeLevel' ? '0 if _shake < 0 else _shake' : '_tilt'));
    }
    if (mod.signal === 'analog') {
        return set(`${obj}.read()`);
    }
    if (DETECTORS[mod.id]) {
        return set(`int(${obj}.detected())`);
    }
    return set('0');
};

/**
 * def _ai_read(v): one look at every reading the Sensors AI learns from, in aiKinds order.
 * @param {Array} connections wired parts
 * @returns {Array<string>} Python lines (empty without sensors)
 */
const sensorsReadDef = connections => {
    const inputs = sensorInputs(connections);
    if (!inputs.length) {
        return [];
    }
    const looked = {};
    const lines = [`# ${inputs.map((input, i) => `v[${i}] ${input.label}`).join(', ')}`, 'def _ai_read(v):'];
    inputs.forEach((input, i) => readLines(input, i, looked).forEach(l => lines.push(l)));
    return lines;
};

// The tbai capture for this kind, or null when the parts for it are not on the board.
const captureExpr = (kind, connections) => {
    if (!kind || kindProblem(kind, connections)) {
        return null;
    }
    if (kind === 'motion') {
        const conn = (connections || []).find(c => {
            const mod = moduleById(c.moduleId);
            return mod && mod.id === 'mpu6050';
        });
        return conn ? `tbai.Motion(${partVar(conn)})` : null;
    }
    return `tbai.Sensors(_ai_read, ${featureCount(kind, connections)})`;
};

/**
 * The lines that set up the AI in main.py, after the parts are made.
 * @param {object} ai project AI ({kind, things, samples, sig})
 * @param {Array} connections wired parts
 * @returns {Array<string>} Python lines
 */
const aiPythonSetup = (ai, connections) => {
    const kind = ai && ai.kind;
    const things = (ai && ai.things) || [];
    const look = lookOf(ai);
    const names = [(look && look.nothing) || 'Nothing'].concat(things.map(t => t.name));
    if (kind === 'camera') {
        return [
            '# Edge AI: your laptop looks through its camera and tells the board over USB.',
            '# Keep Studio open and the cable in.',
            `ai = tbai.Camera(${pyStr(cameraKey(things, look.id))}, [${names.map(pyStr).join(', ')}])`
        ];
    }
    const capture = captureExpr(kind, connections);
    const lines = ['# Edge AI: what it learned is in /ai_model.bin, which Studio writes at Upload.'];
    if (capture && kind === 'sensors') {
        sensorsReadDef(connections).forEach(l => lines.push(l));
        lines.push('');
    }
    lines.push(`ai = tbai.Ai(${capture || 'None'}, [${names.map(pyStr).join(', ')}])`);
    return lines;
};

/**
 * The Edge AI recorder as main.py lines after the parts are made: Studio reads what it prints
 * while the student teaches the AI.
 * @param {string} kind motion | sensors
 * @param {Array} connections wired parts
 * @returns {Array<string>} Python lines
 */
const aiPythonRecorder = (kind, connections) => {
    const capture = captureExpr(kind, connections);
    if (!capture) {
        return ['print("Edge AI: plug in the parts it learns from first")'];
    }
    const lines = ['# Edge AI recorder: Studio reads these lines while you teach the AI.',
        '# Press Upload in Studio to put your program back.'];
    if (kind === 'sensors') {
        sensorsReadDef(connections).forEach(l => lines.push(l));
        lines.push('');
    }
    lines.push(`tbai.record(${capture}, ${pyStr(aiSignature(kind, connections))})`);
    return lines;
};

/**
 * Python condition for an If that asks the AI, or null when it names a thing the AI does not
 * know any more.
 * @param {object} params {sensor: 'aiAnswer', value: thing id | 'nothing' | 'unsure'}
 * @param {object} ai project AI
 * @returns {string|null} condition
 */
const aiPythonCondition = (params, ai) => {
    const value = params && params.value;
    if (value === NOTHING) {
        return `${AI_VAR} == ${PY_NOTHING}`;
    }
    if (value === UNSURE) {
        return `${AI_VAR} == ${PY_NOT_SURE}`;
    }
    const at = ((ai && ai.things) || []).findIndex(t => t.id === value);
    return at === -1 ? null : `${AI_VAR} == ${at + 1}`;
};

/**
 * Why a program that asks the AI cannot be uploaded yet, or null.
 * @param {Array} connections wired parts
 * @param {Array} program block tree
 * @param {object} ai project AI
 * @returns {string|null} the next step
 */
const aiPythonUploadProblem = (connections, program, ai) => {
    // Following a hand needs no examples: the camera finds it anyway.
    if (!asksAi(program)) {
        return null;
    }
    const problem = aiProblem(ai, connections);
    if (problem) {
        return problem;
    }
    let stale = false;
    walkBlocks(program, block => {
        if (block.type === 'if_then' && block.params && block.params.sensor === AI_VAR &&
            !aiPythonCondition(block.params, ai)) {
            stale = true;
        }
    });
    return stale ?
        'An If block asks the AI about something it does not know any more. Pick another answer in it.' :
        null;
};

/**
 * /ai_model.bin for tbai.load(): the trained model as float32 numbers, about 15 KB at most.
 * @param {object} ai project AI with examples
 * @returns {Uint8Array|null} the file, or null when there is nothing to learn from
 */
const aiModelBytes = ai => {
    // What the camera learned stays with the camera: on the laptop.
    const model = ai && ai.kind === 'camera' ? null : trainModel(ai);
    if (!model) {
        return null;
    }
    const F = model.F;
    const N = model.X.length;
    const size = HEAD_SIZE + (4 * F * 2) + (4 * N * F) + N;
    const buf = new ArrayBuffer(size);
    const view = new DataView(buf);
    for (let i = 0; i < MODEL_MAGIC.length; i++) {
        view.setUint8(i, MODEL_MAGIC.charCodeAt(i));
    }
    view.setUint8(4, MODEL_VERSION);
    view.setUint8(5, model.k);
    view.setUint16(6, F, true);
    view.setUint16(8, N, true);
    view.setUint8(10, model.things.length);
    view.setUint8(11, 0);
    view.setFloat32(12, model.limit, true);
    let at = HEAD_SIZE;
    const put = x => {
        view.setFloat32(at, x, true);
        at += 4;
    };
    model.mean.forEach(put);
    model.scale.forEach(put);
    model.X.forEach(row => row.forEach(put));
    model.y.forEach(label => {
        view.setUint8(at, label);
        at += 1;
    });
    return new Uint8Array(buf);
};

export {
    AI_MODEL_PATH,
    PY_NOTHING,
    PY_NOT_SURE,
    aiModelBytes,
    aiPythonCondition,
    aiPythonRecorder,
    aiPythonSetup,
    aiPythonUploadProblem,
    usesAi
};
