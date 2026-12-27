import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import CameraDock from '../../../src/beginner-studio/components/ai/CameraDock.jsx';
import CameraStep from '../../../src/beginner-studio/components/ai/CameraStep.jsx';
import {CameraProvider, useCamera} from '../../../src/beginner-studio/context/CameraContext.jsx';
import {useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {useUpload} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {aiProblem, aiSignature, featureCount, thingLimit} from '../../../src/beginner-studio/domain/ai/aiKinds';
import {parseAiLine} from '../../../src/beginner-studio/domain/ai/aiLine';
import {aiModelBytes, aiPythonUploadProblem, usesAi} from '../../../src/beginner-studio/domain/ai/aiPython';
import {addTake, cleanAi, startKind, toggleKnown} from '../../../src/beginner-studio/domain/ai/aiState';
import {answerLine, cameraKey, hideQuestions, placeOf, settle} from '../../../src/beginner-studio/domain/ai/cameraLink';
import {classify, classifyLook, trainModel} from '../../../src/beginner-studio/domain/ai/knn';
import {LOOKS, MAX_KNOWN} from '../../../src/beginner-studio/domain/ai/looks';
import {buildSensorOptions, buildValueOptions} from '../../../src/beginner-studio/domain/condition';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import useBoardLines from '../../../src/beginner-studio/hooks/useBoardLines';
import useCameraTeacher from '../../../src/beginner-studio/hooks/useCameraTeacher';
import {HAND_FEATURES, otherHand} from '../../../src/lib/vision/points';
import {EMBEDDING, PICTURE_FEATURES, colours, pictureFeatures, squeeze} from '../../../src/lib/vision/picture';
import * as eye from '../../../src/lib/vision/eye';
import * as monitor from '../../../src/lib/web-serial/serial-monitor';

jest.mock('../../../src/beginner-studio/context/StudioContext.jsx', () => ({useStudio: jest.fn()}));
jest.mock('../../../src/beginner-studio/context/UploadContext.jsx', () => ({useUpload: jest.fn()}));
jest.mock('../../../src/beginner-studio/hooks/useBoardLines', () => jest.fn());
jest.mock('../../../src/lib/vision/eye', () => ({openEye: jest.fn()}));
jest.mock('../../../src/lib/web-serial/serial-monitor', () => ({isSerialMonitoring: jest.fn(), writeSerialMonitor: jest.fn()}));

const K = new Proxy({}, {get: () => '#888888'});
const SIG = 'camera:1+py';
const dots = (r, g, b, n = 64) => Uint8ClampedArray.from([].concat(...Array.from({length: n}, () => [r, g, b, 255])));
const picture = (at, wobble = 0) => Array.from({length: PICTURE_FEATURES}, (_, i) => (i === at ? 1 : 0) + ((((i * 7) + wobble) % 5) * 0.01));
const THUMB = 3;
const EMPTY = 40;

const taught = () => {
    const ids = ['thumb', 'empty'];
    let ai = startKind(null, 'camera', () => ids.shift());
    [['thumb', THUMB], ['empty', EMPTY]].forEach(([id, at]) => {
        ai = addTake(ai, id, Array.from({length: 10}, (_, k) => picture(at, k)), SIG);
    });
    return ai;
};
const asks = value => [{uid: 'if', type: 'if_then', params: {sensor: 'aiAnswer', op: 'is', value}, children: [], elseChildren: []}];
const LED = [{id: 'led', moduleId: 'led', portId: 'D1'}];

describe('a picture as numbers', () => {
    test('is 64 numbers, the same ones every time', () => {
        const embedding = Array.from({length: EMBEDDING}, (_, i) => Math.sin(i));
        const f = pictureFeatures(embedding, dots(200, 30, 30));
        expect(f).toHaveLength(64);
        // Saved projects are made of these numbers: if this changes, the signature in aiKinds.js has to change too.
        expect(squeeze(embedding).slice(0, 4).map(v => Number(v.toFixed(4)))).toEqual([-0.0174, 0.1003, -0.0496, -0.0375]);
        expect(squeeze(embedding).reduce((sum, v) => sum + (v * v), 0)).toBeCloseTo(1, 6);
    });

    test('tells colours apart, and grey says nothing', () => {
        const red = colours(dots(200, 30, 30));
        const green = colours(dots(30, 160, 50));
        expect(red.indexOf(Math.max(...red))).toBe(0);
        expect(green.indexOf(Math.max(...green))).toBe(4);
        expect(colours(dots(120, 122, 121)).every(v => v === 0)).toBe(true);
    });
});

describe('what the camera learns', () => {
    test('needs no part, and starts with two things', () => {
        const ai = startKind(null, 'camera', () => `t${Math.random()}`);
        expect(ai.look).toBe('any');
        expect(ai.things.map(t => t.name)).toEqual(['Red card', 'Empty view']);
        expect(aiSignature('camera', [])).toBe(SIG);
        expect(featureCount('camera', LED)).toBe(PICTURE_FEATURES);
        expect(aiProblem(ai, [])).toMatch(/Record 10 more examples of “Red card”/);
        expect(aiProblem(taught(), [])).toBeNull();
        expect(cleanAi(JSON.parse(JSON.stringify(taught()))).samples).toHaveLength(20);
    });

    test('names a picture, and is not sure about something new', () => {
        const model = trainModel(taught());
        expect(classify(model, picture(THUMB, 3)).thing.id).toBe('thumb');
        expect(classify(model, picture(EMPTY, 2)).thing.id).toBe('empty');
        expect(classify(model, picture(20)).unsure).toBe(true);
    });

    test('numbers that hardly change do not drown the ones that matter', () => {
        // Number 0 tells the things apart; the others are noise a hundred times smaller.
        const noisy = (level, k) => Array.from({length: 64}, (_, i) => (i ? (((i * 31) + (k * 17)) % 11) * 0.001 : level));
        const ids = ['a', 'b'];
        let ai = startKind(null, 'camera', () => ids.shift());
        ai = addTake(ai, 'a', Array.from({length: 10}, (_, k) => noisy(0, k)), SIG);
        ai = addTake(ai, 'b', Array.from({length: 10}, (_, k) => noisy(1, k)), SIG);
        const model = trainModel(ai);
        expect(new Set(model.scale).size).toBe(1);
        expect(classify(model, noisy(0.98, 55)).thing.id).toBe('b');
        expect(classify(model, noisy(0.02, 77)).thing.id).toBe('a');
    });

    test('stays on the laptop: the board gets the names, not the examples', () => {
        const ai = taught();
        const code = generatePython(LED, asks('thumb'), {ai});
        expect(code).toContain(`ai = tbai.Camera("${cameraKey(ai.things)}", ["Nothing", "Red card", "Empty view"])`);
        expect(code).toContain('if aiAnswer == 1:');
        expect(aiModelBytes(ai)).toBeNull();
        expect(aiPythonUploadProblem(LED, asks('thumb'), ai)).toBeNull();
        const option = buildSensorOptions(LED, ai).find(o => o.ai);
        expect(option.choices.map(c => c.label)).toEqual(['Red card', 'Empty view', 'Not sure']);
        expect([option.label, option.phrase]).toEqual(['Camera', 'sees']);
    });

    test('a project from before there was a choice still knows its pictures', () => {
        const old = JSON.parse(JSON.stringify(taught()));
        delete old.look;
        const ai = cleanAi(old);
        expect([ai.look, ai.samples.length]).toEqual(['any', 20]);
        expect(aiProblem(ai, [])).toBeNull();
        expect(cameraKey(ai.things, ai.look)).toBe(cameraKey(ai.things));
    });
});

describe('what the camera looks for', () => {
    const start = look => {
        let n = 0;
        return startKind(null, 'camera', () => `t${++n}`, look);
    };
    const hand = (thumb, k = 0) => Array.from({length: HAND_FEATURES}, (_, i) => Math.sin(i) + (i > 1 && i < 9 ? thumb : 0) + (((i * 7) + k) % 5) * 0.01);
    const knowsHands = () => {
        const sig = aiSignature('camera', [], 'hand');
        let ai = start('hand');
        ai = addTake(ai, 't1', Array.from({length: 10}, (_, k) => hand(0, k)), sig);
        return addTake(ai, 't2', Array.from({length: 10}, (_, k) => hand(1, k)), sig);
    };

    test('every look starts with something that makes sense', () => {
        expect(LOOKS.map(l => [l.id, start(l.id).things.map(t => t.name)])).toEqual([
            ['hand', ['Thumbs up', 'Open hand']],
            ['body', ['Arms up', 'Arms down']],
            ['colour', ['Red', 'Green', 'Blue']],
            ['shape', ['Circle', 'Triangle', 'Square']],
            ['objects', ['Cup', 'Phone']],
            ['text', ['STOP', 'GO']],
            ['any', ['Red card', 'Empty view']]
        ]);
        LOOKS.forEach(l => {
            const ai = start(l.id);
            expect(cleanAi(JSON.parse(JSON.stringify(ai)))).toEqual(ai);
            // Only what is taught needs examples.
            expect(aiProblem(ai, []) === null).toBe(!l.taught);
        });
    });

    test('another look forgets what the one before knew', () => {
        const colour = startKind(knowsHands(), 'camera', () => 'x', 'colour');
        expect(colour.things.map(t => t.id)).toEqual(['red', 'green', 'blue']);
        expect(colour.samples).toEqual([]);
        expect(startKind(colour, 'motion', () => 'x').things.map(t => t.name)).toEqual(['Wave', 'Circle']);
        expect(startKind(knowsHands(), 'camera', () => 'x', 'body').things.map(t => [t.id, t.name])).toEqual([['t1', 'Arms up'], ['t2', 'Arms down']]);
    });

    test('things it knows are switched on and off, at most eight', () => {
        let ai = start('colour');
        ai = toggleKnown(toggleKnown(ai, 'green'), 'yellow');
        expect(ai.things.map(t => t.id)).toEqual(['red', 'yellow', 'blue']);
        expect(toggleKnown(ai, 'nonsense')).toBe(ai);
        let many = start('objects');
        LOOKS.find(l => l.id === 'objects').known.slice(0, 20).forEach(k => {
            many = many.things.some(t => t.id === k.id) ? many : toggleKnown(many, k.id);
        });
        expect(many.things).toHaveLength(MAX_KNOWN);
        expect(thingLimit(many)).toBe(MAX_KNOWN);
        const none = ['red', 'yellow', 'blue'].reduce(toggleKnown, ai);
        expect(aiProblem(none, [])).toBe('Pick at least one colour in Edge AI.');
        // A saved project cannot bring things the look does not know.
        expect(cleanAi({kind: 'camera', look: 'shape', things: [{id: 'circle', name: 'Circle'}, {id: 'os', name: 'os'}]}).things).toHaveLength(1);
    });

    test('a hand sign counts for the other hand too, and a new sign is not sure', () => {
        const model = trainModel(knowsHands());
        expect(classifyLook(model, hand(0, 3), 'hand')).toBe('t1');
        expect(classifyLook(model, hand(1, 3), 'hand')).toBe('t2');
        expect(classifyLook(model, otherHand(hand(1, 3)), 'hand')).toBe('t2');
        expect(classifyLook(model, hand(-1, 3), 'hand')).toBe('unsure');
    });

    test('the program asks once, and blocks can follow where it is', () => {
        const ai = start('colour');
        const values = buildValueOptions(LED, ai).filter(v => v.moduleId === 'ai');
        expect(values.map(v => [v.id, v.label, v.top])).toEqual([
            ['cameraX', 'Colour left–right', 100], ['cameraY', 'Colour up–down', 100], ['cameraSize', 'Colour size', 100]
        ]);
        const follow = [
            {uid: 'a', type: 'set_brightness', cid: 'led', params: {brightness: 1, brightnessVar: 'cameraY'}},
            {uid: 'b', type: 'if_then', params: {sensor: 'cameraX', op: '>', value: 50}, children: [], elseChildren: []}
        ].concat(asks('green'));
        const code = generatePython(LED, follow, {ai});
        expect(code).toContain(`tbai.Camera("${cameraKey(ai.things, 'colour')}", ["No colour", "Red", "Green", "Blue"])`);
        expect(code.match(/ai\.ask\(\)/g)).toHaveLength(1);
        expect(code).toContain('led.brightness(min(100, max(0, int(ai.y))) * 255 // 100)');
        expect(code).toContain('if ai.x > 50:');
        expect(code).toContain('if aiAnswer == 2:');
        expect(buildSensorOptions(LED, ai).find(o => o.ai).choices.map(c => c.label)).toEqual(['Red', 'Green', 'Blue', 'No colour']);
    });

    test('following a hand needs no examples, and nothing to follow means a plain number', () => {
        const follow = [{uid: 'a', type: 'set_brightness', cid: 'led', params: {brightness: 90, brightnessVar: 'cameraY'}}];
        const ai = Object.assign(start('hand'), {things: []});
        expect(usesAi(follow, ai)).toBe(true);
        expect(aiPythonUploadProblem(LED, follow, ai)).toBeNull();
        expect(generatePython(LED, follow, {ai})).toContain('aiAnswer = ai.ask()');
        const without = generatePython(LED, follow, {ai: start('any')});
        expect(without).toContain('led.brightness(90)');
        expect(without).not.toContain('tbai');
    });
});

describe('the talk between board and laptop', () => {
    const things = [{id: 'a', name: 'A'}, {id: 'b', name: 'B'}];

    test('a question carries the key of the things the program knows', () => {
        expect(cameraKey(things)).toMatch(/^[0-9a-f]{8}$/);
        expect(cameraKey(things)).not.toBe(cameraKey(things.slice().reverse()));
        expect(cameraKey([{id: 'a', name: 'Renamed'}, things[1]])).toBe(cameraKey(things));
        expect(parseAiLine(`TBAI1,Q,${cameraKey(things)}\r`)).toEqual({type: 'question', key: cameraKey(things)});
        expect(parseAiLine('TBAI1,Q,nonsense')).toBeNull();
    });

    test('an answer is the place of the thing, or 9', () => {
        expect(answerLine(things, 'b')).toBe('TBAI1,A,2\n');
        expect(answerLine(things, 'unsure')).toBe('TBAI1,A,9\n');
        expect(answerLine(things, 'gone')).toBe('TBAI1,A,9\n');
        expect(answerLine(things, 'nothing')).toBe('TBAI1,A,0\n');
        expect(answerLine(things, 'a', {x: 12, y: 80, size: 30})).toBe('TBAI1,A,1,12,80,30\n');
    });

    test('left and right are as in a mirror, up is more, and nothing leaves it where it was', () => {
        const box = {x: 0.1, y: 0.1, w: 0.2, h: 0.2};
        const first = placeOf(null, box, true);
        expect(first).toEqual({x: 80, y: 80, size: 20});
        expect(placeOf(null, box, false).x).toBe(20);
        // It glides to the next place.
        const second = placeOf(first, {x: 0.5, y: 0.5, w: 0.2, h: 0.2}, true);
        expect(second).toEqual({x: 60, y: 60, size: 20});
        expect(placeOf(second, null, true)).toEqual({x: 60, y: 60, size: 0});
        expect(placeOf(null, null, true)).toEqual({x: 50, y: 50, size: 0});
    });

    test('one odd picture changes nothing, two do', () => {
        let seen = settle(null, 'a');
        expect(seen.now).toBe('a');
        seen = settle(seen, 'b');
        expect(seen.now).toBe('a');
        expect(settle(seen, 'a').now).toBe('a');
        expect(settle(seen, 'b').now).toBe('b');
    });

    test('Board messages leaves the questions out, however the text is cut', () => {
        const text = 'LED: ON\r\nTBAI1,Q,12345678\r\nTBAI1,X\r\nTemp: 2';
        for (let size = 1; size < text.length; size++) {
            const shown = hideQuestions();
            let out = '';
            for (let i = 0; i < text.length; i += size) {
                out += shown(text.slice(i, i + size));
            }
            expect(out).toBe('LED: ON\r\nTBAI1,X\r\nTemp: 2');
        }
    });
});

describe('the camera in Studio', () => {
    let root;
    let camera;
    let teacher;
    let taken;
    let track;
    let studio;
    let upload;
    let seesNow;
    const setBusy = jest.fn();
    const Probe = () => {
        camera = useCamera();
        teacher = useCameraTeacher({onTake: (...args) => taken.push(args), setBusy});
        return <React.Fragment><CameraDock /><CameraStep /></React.Fragment>;
    };
    const render = overrides => {
        studio = Object.assign({K, view: 'code', ai: taught(), program: asks('thumb')}, overrides);
        useStudio.mockReturnValue(studio);
        useUpload.mockReturnValue(upload);
        act(() => {
            ReactDOM.render(<CameraProvider><Probe /></CameraProvider>, root);
        });
    };
    const settleDown = async () => {
        for (let i = 0; i < 12; i++) {
            await Promise.resolve();
        }
    };
    // This React has no async act: let the promises run, then draw again.
    const turnOn = async () => {
        camera.start();
        await settleDown();
        render(studio);
    };
    const tick = ms => act(() => {
        jest.runTimersToTime(ms);
    });
    const boardSays = async line => {
        const calls = useBoardLines.mock.calls;
        act(() => calls[calls.length - 1][0].onLine(line));
        await settleDown();
    };
    const listening = () => useBoardLines.mock.calls[useBoardLines.mock.calls.length - 1][0].active;

    beforeEach(() => {
        jest.useFakeTimers();
        root = document.createElement('div');
        document.body.appendChild(root);
        taken = [];
        seesNow = THUMB;
        track = {stop: jest.fn(), onended: null};
        upload = {connected: true, busy: false, phase: 'idle', teaching: false};
        const stream = {getTracks: () => [track], getVideoTracks: () => [track]};
        Object.defineProperty(navigator, 'mediaDevices', {configurable: true, value: {getUserMedia: jest.fn(() => Promise.resolve(stream))}});
        window.HTMLMediaElement.prototype.play = () => Promise.resolve();
        eye.openEye.mockImplementation(() => Promise.resolve({see: (video, wanted) => (typeof seesNow === 'function' ? seesNow(wanted) : {f: picture(seesNow)})}));
        monitor.isSerialMonitoring.mockReturnValue(true);
        monitor.writeSerialMonitor.mockReturnValue(Promise.resolve());
    });
    afterEach(() => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        root.remove();
        jest.clearAllMocks();
        jest.useRealTimers();
    });

    test('stays off until somebody turns it on, and shows what it takes the picture for', async () => {
        render();
        expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
        expect(root.textContent).toContain('This program looks through your camera.');
        expect(listening()).toBe(false);
        await turnOn();
        expect(camera.status).toBe('on');
        expect(navigator.mediaDevices.getUserMedia.mock.calls[0][0].audio).toBe(false);
        tick(450);
        expect(root.querySelector('aside [role="status"]').textContent).toBe('Red card');
        expect(listening()).toBe(true);
    });

    test('answers the board’s question, and only a question about these things', async () => {
        render();
        await turnOn();
        tick(450);
        const key = cameraKey(studio.ai.things);
        await boardSays('LED: ON');
        expect(monitor.writeSerialMonitor).not.toHaveBeenCalled();
        await boardSays(`TBAI1,Q,${key}`);
        expect(monitor.writeSerialMonitor.mock.calls).toEqual([['TBAI1,A,1\n']]);
        seesNow = EMPTY;
        tick(450);
        await boardSays(`TBAI1,Q,${key}`);
        expect(monitor.writeSerialMonitor.mock.calls[1]).toEqual(['TBAI1,A,2\n']);
        await boardSays('TBAI1,Q,00000000');
        expect(monitor.writeSerialMonitor).toHaveBeenCalledTimes(2);
        expect(root.textContent).toContain('You changed what it learns.');
    });

    test('never writes once the port belongs to an upload', async () => {
        render();
        await turnOn();
        tick(450);
        monitor.isSerialMonitoring.mockReturnValue(false);
        await boardSays(`TBAI1,Q,${cameraKey(studio.ai.things)}`);
        expect(monitor.writeSerialMonitor).not.toHaveBeenCalled();
        upload = Object.assign({}, upload, {busy: true});
        render(studio);
        expect(listening()).toBe(false);
    });

    test('goes off with its light when nothing needs it any more', async () => {
        render();
        await turnOn();
        render({view: 'code', program: []});
        expect(track.stop).toHaveBeenCalled();
        expect(camera.status).toBe('off');
        expect(root.querySelector('aside')).toBeNull();
    });

    test('sending the program turns it on; sending the recorder of another AI does not', async () => {
        render();
        upload = Object.assign({}, upload, {phase: 'uploading', busy: true, teaching: true});
        render(studio);
        expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
        upload = Object.assign({}, upload, {teaching: false});
        render(studio);
        expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
        await settleDown();
    });

    test('says what to do when Chrome or another program is in the way', async () => {
        const cases = [['NotAllowedError', 'not allowed'], ['NotReadableError', 'Zoom or Teams'], ['NotFoundError', 'No camera found']];
        render();
        for (const [name, text] of cases) {
            navigator.mediaDevices.getUserMedia.mockReturnValueOnce(Promise.reject(Object.assign(new Error('x'), {name})));
            await turnOn();
            expect(camera.status).toBe('error');
            expect(root.querySelector('aside [role="alert"]').textContent).toContain(text);
        }
        eye.openEye.mockReturnValueOnce(Promise.reject(Object.assign(new Error('x'), {name: 'LoadError'})));
        await turnOn();
        expect(root.textContent).toContain('Check the internet');
        expect(track.stop).toHaveBeenCalled();
        await turnOn();
        expect(camera.status).toBe('on');
        act(() => track.onended());
        expect(root.textContent).toContain('The camera went away.');
    });

    test('records ten pictures in three seconds, and keeps what it has when the camera goes off', async () => {
        render({view: 'ai', program: []});
        expect(teacher.board).toBe('off');
        await turnOn();
        expect(teacher.board).toBe('ready');
        act(() => teacher.record('thumb', 40));
        expect(setBusy).toHaveBeenLastCalledWith(true);
        tick(1500);
        expect(teacher.recording).toEqual({thing: 'thumb', got: 5, target: 10});
        tick(1600);
        expect(teacher.recording).toBeNull();
        expect(setBusy).toHaveBeenLastCalledWith(false);
        expect(taken.map(([id, f]) => [id, f.length, f[0].length])).toEqual([['thumb', 10, 64]]);
        act(() => teacher.record('empty', 4));
        tick(600);
        act(() => camera.stop());
        expect(taken[1][0]).toBe('empty');
        expect(taken[1][1]).toHaveLength(2);
    });

    test('a colour goes to the board with its place, and another look needs another AI', async () => {
        let n = 0;
        const ai = startKind(null, 'camera', () => `t${++n}`, 'colour');
        seesNow = wanted => (wanted.some(t => t.id === 'green') ? {id: 'green', box: {x: 0.4, y: 0.4, w: 0.2, h: 0.2}} : {id: null});
        render({ai, program: asks('green')});
        await turnOn();
        expect(eye.openEye.mock.calls[0][0]).toBe('colour');
        tick(450);
        expect(root.querySelector('aside [role="status"]').textContent).toBe('Green');
        await boardSays(`TBAI1,Q,${cameraKey(ai.things, 'colour')}`);
        expect(monitor.writeSerialMonitor.mock.calls).toEqual([['TBAI1,A,2,50,50,20\n']]);
        seesNow = () => ({id: null});
        tick(450);
        expect(root.querySelector('aside [role="status"]').textContent).toBe('No colour');
        render({ai: startKind(ai, 'camera', () => `t${++n}`, 'shape'), program: asks('circle')});
        await settleDown();
        expect(eye.openEye.mock.calls[1][0]).toBe('shape');
    });

    test('from a hand to a colour while the camera is on: the old bones are forgotten', async () => {
        seesNow = () => ({f: new Array(HAND_FEATURES).fill(0.1), points: new Array(21).fill({x: 0.5, y: 0.5}), box: {x: 0.4, y: 0.4, w: 0.2, h: 0.2}});
        render({view: 'ai', program: [], ai: startKind(null, 'camera', () => 'thumb', 'hand')});
        await turnOn();
        tick(450);
        expect(root.querySelector('[data-saw="points"]')).not.toBeNull();
        expect(camera.answer).toBe('unsure');
        seesNow = () => ({id: 'red', box: {x: 0.4, y: 0.4, w: 0.2, h: 0.2}});
        render({view: 'ai', program: [], ai: startKind(studio.ai, 'camera', () => 'x', 'colour')});
        expect([camera.latest, camera.answer]).toEqual([null, null]);
        await settleDown();
        render(studio);
        tick(450);
        expect(root.querySelector('[data-saw="box"]')).not.toBeNull();
        expect(camera.answer).toBe('red');
    });

    test('teaching a hand waits until there is one, and draws its bones', async () => {
        const point = {x: 0.5, y: 0.5};
        seesNow = () => ({f: null});
        render({view: 'ai', program: [], ai: startKind(null, 'camera', () => 'thumb', 'hand')});
        await turnOn();
        act(() => teacher.record('thumb', 40));
        tick(900);
        expect(teacher.recording.got).toBe(0);
        expect(root.textContent).toContain('Hold one hand in front of the camera.');
        seesNow = () => ({f: new Array(HAND_FEATURES).fill(0.1), points: new Array(21).fill(point), box: {x: 0.4, y: 0.4, w: 0.2, h: 0.2}});
        tick(900);
        expect(teacher.recording.got).toBeGreaterThan(1);
        expect(root.textContent).toContain('It sees your hand.');
        // This jsdom cannot search for tags inside an svg.
        expect(root.querySelector('[data-saw="points"]').innerHTML.match(/<circle/g)).toHaveLength(21);
    });
});
