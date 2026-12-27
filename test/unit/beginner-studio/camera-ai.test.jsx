import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import CameraDock from '../../../src/beginner-studio/components/ai/CameraDock.jsx';
import CameraStep from '../../../src/beginner-studio/components/ai/CameraStep.jsx';
import {CameraProvider, useCamera} from '../../../src/beginner-studio/context/CameraContext.jsx';
import {useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {useUpload} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {aiProblem, aiSignature, featureCount} from '../../../src/beginner-studio/domain/ai/aiKinds';
import {parseAiLine} from '../../../src/beginner-studio/domain/ai/aiLine';
import {aiModelBytes, aiPythonUploadProblem} from '../../../src/beginner-studio/domain/ai/aiPython';
import {addTake, cleanAi, startKind} from '../../../src/beginner-studio/domain/ai/aiState';
import {answerLine, cameraKey, hideQuestions, settle} from '../../../src/beginner-studio/domain/ai/cameraLink';
import {classify, trainModel} from '../../../src/beginner-studio/domain/ai/knn';
import {buildSensorOptions} from '../../../src/beginner-studio/domain/condition';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import useBoardLines from '../../../src/beginner-studio/hooks/useBoardLines';
import useCameraTeacher from '../../../src/beginner-studio/hooks/useCameraTeacher';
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
        expect(ai.things.map(t => t.name)).toEqual(['Thumbs up', 'Empty view']);
        expect(aiSignature('camera', [])).toBe(SIG);
        expect(featureCount('camera', LED)).toBe(PICTURE_FEATURES);
        expect(aiProblem(ai, [])).toMatch(/Record 10 more examples of “Thumbs up”/);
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
        expect(code).toContain(`ai = tbai.Camera("${cameraKey(ai.things)}", ["Nothing", "Thumbs up", "Empty view"])`);
        expect(code).toContain('if aiAnswer == 1:');
        expect(aiModelBytes(ai)).toBeNull();
        expect(aiPythonUploadProblem(LED, asks('thumb'), ai)).toBeNull();
        const option = buildSensorOptions(LED, ai).find(o => o.ai);
        expect(option.choices.map(c => c.label)).toEqual(['Thumbs up', 'Empty view', 'Not sure']);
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
        expect(answerLine(things, things[1])).toBe('TBAI1,A,2\n');
        expect(answerLine(things, null)).toBe('TBAI1,A,9\n');
        expect(answerLine(things, {id: 'gone'})).toBe('TBAI1,A,9\n');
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
        eye.openEye.mockImplementation(() => Promise.resolve({look: () => picture(seesNow)}));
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
        expect(root.querySelector('aside [role="status"]').textContent).toBe('Thumbs up');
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
});
