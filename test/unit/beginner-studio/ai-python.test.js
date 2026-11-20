import fs from 'fs';
import path from 'path';

import {MICROPYTHON} from '../../../src/beginner-studio/domain/boardLanguage';
import {aiProblem, aiSignature} from '../../../src/beginner-studio/domain/ai/aiKinds';
import {
    aiModelBytes,
    aiPythonCondition,
    aiPythonUploadProblem,
    usesAiPython
} from '../../../src/beginner-studio/domain/ai/aiPython';
import {classify, trainModel} from '../../../src/beginner-studio/domain/ai/knn';
import {generatePython, generatePythonRecorder} from '../../../src/beginner-studio/domain/pycodegen';
import {TEMPLATES} from '../../../src/beginner-studio/domain/templates';

// The same fixture prototypes/micropython/tests/test_tbai.py checks on the simulated board.
const FIXTURE = JSON.parse(fs.readFileSync(
    path.join(__dirname, '..', '..', '..', 'prototypes', 'micropython', 'tests', 'fixtures', 'knn_cases.json'),
    'utf8'
));

const conn = (id, moduleId, portId) => ({id, moduleId, portId, pin: '-'});
const ifAi = (value, children) => ({
    uid: `if-${value}`,
    type: 'if_then',
    params: {sensor: 'aiAnswer', op: 'is', value},
    children: children || [],
    elseChildren: []
});
const ledOn = {uid: 'l1', type: 'set_on', cid: 'led', params: {on: true}};

const things = [{id: 'w', name: 'Wave'}, {id: 'c', name: 'Circle'}];
const examples = (thing, at, n) => Array.from({length: n}, (_, i) => ({
    thing, take: `${thing}-1`, f: Array.from({length: 24}, (__, j) => at + (i * 0.01) + (j * 0.001))
}));
const motionAi = sig => ({kind: 'motion', things, samples: examples('w', 0, 10).concat(examples('c', 1, 10)), sig});
const wand = [conn('mpu', 'mpu6050', 'I2C'), conn('led', 'led', 'D13')];

describe('Edge AI signatures per platform', () => {
    test('MicroPython recordings carry their own mark', () => {
        expect(aiSignature('motion', wand)).toBe('motion:mpu6050');
        expect(aiSignature('motion', wand, MICROPYTHON)).toBe('motion:mpu6050+py');
        expect(aiSignature('nope', wand, MICROPYTHON)).toBe('');
    });

    test('examples from the Arduino recorder are recorded again on MicroPython', () => {
        const arduino = motionAi('motion:mpu6050');
        expect(aiProblem(arduino, wand)).toBeNull();
        expect(aiProblem(arduino, wand, MICROPYTHON)).toMatch(/Record the examples again/);
        expect(aiProblem(motionAi('motion:mpu6050+py'), wand, MICROPYTHON)).toBeNull();
    });
});

describe('Edge AI in MicroPython programs', () => {
    test('a Motion program asks once per pass and compares the answer', () => {
        const program = [ifAi('w', [ledOn]), ifAi('nothing'), ifAi('unsure')];
        const code = generatePython(wand, program, {ai: motionAi('motion:mpu6050+py')});
        expect(code).toContain('import tbai');
        expect(code).toContain('aiAnswer = 0');
        expect(code).toContain('ai = tbai.Ai(tbai.Motion(mpu6050), ["Nothing", "Wave", "Circle"])');
        expect(code.match(/aiAnswer = ai\.ask\(\)/g)).toHaveLength(1);
        expect(code.indexOf('aiAnswer = ai.ask()')).toBeLessThan(code.indexOf('if aiAnswer == 1:'));
        expect(code).toContain('if aiAnswer == 0:');
        expect(code).toContain('if aiAnswer == 9:');
        // The examples live in /ai_model.bin, never in the program.
        expect(code).not.toMatch(/\d+\.\d{3}, \d+\.\d{3}/);
    });

    test('a Sensors program reads every sensor in the order the AI learned them', () => {
        const parts = [
            conn('u', 'ultra', 'D5'), conn('d', 'dht', 'A1'), conn('m', 'mpu6050', 'I2C'), conn('p', 'pir', 'D13')
        ];
        const ai = {kind: 'sensors', things, samples: [], sig: null};
        const code = generatePython(parts, [ifAi('w')], {ai});
        expect(code).toContain([
            'def _ai_read(v):',
            '    _d = ultra.cm()',
            '    v[0] = 400 if _d < 0 else _d',
            '    _r = dht.humidity()',
            '    if _r >= 0:',
            '        v[1] = _r',
            '    v[2] = int(pir.detected())',
            '    _tilt, _shake = mpu6050.read()',
            '    v[3] = 0 if _shake < 0 else _shake',
            '    _r = dht.temperature()',
            '    if _r >= 0:',
            '        v[4] = _r',
            '    v[5] = _tilt'
        ].join('\n'));
        expect(code).toContain('ai = tbai.Ai(tbai.Sensors(_ai_read, 6), ["Nothing", "Wave", "Circle"])');
    });

    test('without the parts it learns from, the AI answers Not sure', () => {
        const code = generatePython([conn('led', 'led', 'D13')], [ifAi('w')], {ai: motionAi(null)});
        expect(code).toContain('ai = tbai.Ai(None, ["Nothing", "Wave", "Circle"])');
    });

    test('Cloud gets one 0/1 reading per thing', () => {
        const parts = wand.concat([conn('cl', 'cloud', 'ONBOARD')]);
        const code = generatePython(parts, [ifAi('w')], {ai: motionAi('motion:mpu6050+py')});
        expect(code).toContain('    cloud.set("ai_wave", 1 if aiAnswer == 1 else 0)');
        expect(code).toContain('    cloud.set("ai_circle", 1 if aiAnswer == 2 else 0)');
    });

    test('programs that do not ask the AI do not load it', () => {
        const code = generatePython(wand, [ledOn], {ai: motionAi('motion:mpu6050+py')});
        expect(code).not.toContain('tbai');
        expect(usesAiPython([ledOn])).toBe(false);
        expect(usesAiPython([ifAi('w')])).toBe(true);
    });

    test('the recorder streams examples instead of running the program, and never joins Cloud', () => {
        const parts = wand.concat([conn('cl', 'cloud', 'ONBOARD')]);
        const code = generatePythonRecorder('motion', parts);
        expect(code).toContain('tbai.record(tbai.Motion(mpu6050), "motion:mpu6050+py")');
        expect(code).not.toContain('while True');
        expect(code).not.toContain('cloud');
        expect(code).toContain('print("TinkerBit Beginner ready")');
    });

    test('every Edge AI template becomes a MicroPython program that asks the AI', () => {
        TEMPLATES.filter(t => t.ai).forEach(t => {
            const code = generatePython(t.connections, t.program, {ai: t.ai});
            expect(code).toContain('ai = tbai.Ai(tbai.');
            expect(code).toContain('aiAnswer = ai.ask()');
            expect(code).not.toContain('Not in MicroPython yet');
        });
    });
});

describe('Edge AI upload checks in MicroPython', () => {
    test('ready when taught with the MicroPython recorder', () => {
        expect(aiPythonUploadProblem(wand, [ifAi('w')], motionAi('motion:mpu6050+py'))).toBeNull();
        expect(aiPythonUploadProblem(wand, [ledOn], null)).toBeNull();
    });

    test('says what is missing first', () => {
        const short = Object.assign(motionAi('motion:mpu6050+py'), {samples: examples('w', 0, 10)});
        expect(aiPythonUploadProblem(wand, [ifAi('w')], short)).toMatch(/Record 10 more examples of “Circle”/);
        expect(aiPythonUploadProblem(wand, [ifAi('w')], motionAi('motion:mpu6050')))
            .toMatch(/Record the examples again/);
        expect(aiPythonUploadProblem(wand, [ifAi('gone')], motionAi('motion:mpu6050+py')))
            .toMatch(/asks the AI about something it does not know any more/);
    });

    test('conditions name things by their place, plus Nothing and Not sure', () => {
        const ai = motionAi(null);
        expect(aiPythonCondition({value: 'c'}, ai)).toBe('aiAnswer == 2');
        expect(aiPythonCondition({value: 'nothing'}, ai)).toBe('aiAnswer == 0');
        expect(aiPythonCondition({value: 'unsure'}, ai)).toBe('aiAnswer == 9');
        expect(aiPythonCondition({value: 'gone'}, ai)).toBeNull();
    });
});

describe('/ai_model.bin', () => {
    test('header, then means, scales, examples and labels as little-endian float32', () => {
        const ai = motionAi('motion:mpu6050+py');
        const model = trainModel(ai);
        const bytes = aiModelBytes(ai);
        const view = new DataView(bytes.buffer);
        expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('TBAI');
        expect(view.getUint8(4)).toBe(1);
        expect(view.getUint8(5)).toBe(model.k);
        expect(view.getUint16(6, true)).toBe(24);
        expect(view.getUint16(8, true)).toBe(20);
        expect(view.getUint8(10)).toBe(2);
        expect(view.getFloat32(12, true)).toBeCloseTo(model.limit, 4);
        expect(bytes.length).toBe(16 + (2 * 24 * 4) + (20 * 24 * 4) + 20);
        expect(view.getFloat32(16, true)).toBeCloseTo(model.mean[0], 5);
        expect(view.getFloat32(16 + (24 * 4), true)).toBeCloseTo(model.scale[0], 4);
        expect(view.getFloat32(16 + (48 * 4) + (5 * 24 * 4) + (3 * 4), true)).toBeCloseTo(model.X[5][3], 5);
        expect(Array.from(bytes.slice(bytes.length - 20))).toEqual(model.y);
        // A 4-thing AI with 40 examples each stays small.
        expect(16 + (2 * 24 * 4) + (160 * 24 * 4) + 160).toBeLessThan(16 * 1024);
    });

    test('nothing to send without examples', () => {
        expect(aiModelBytes({kind: 'motion', things, samples: [], sig: null})).toBeNull();
    });

    test('Studio still makes the shared fixture, and the browser still gives its answers', () => {
        expect(Buffer.from(aiModelBytes(FIXTURE.ai)).toString('hex')).toBe(FIXTURE.model_hex);
        const model = trainModel(FIXTURE.ai);
        const answers = FIXTURE.queries.map(q => {
            const r = classify(model, q);
            return r.unsure ? 9 : FIXTURE.ai.things.indexOf(r.thing) + 1;
        });
        expect(answers).toEqual(FIXTURE.expected);
    });
});
