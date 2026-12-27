import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import AiView from '../../../src/beginner-studio/components/ai/AiView.jsx';
import {useCamera} from '../../../src/beginner-studio/context/CameraContext.jsx';
import {useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {useUpload} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {addTake, addThing, setKind, startKind} from '../../../src/beginner-studio/domain/ai/aiState';
import useAiRecorder from '../../../src/beginner-studio/hooks/useAiRecorder';

jest.mock('../../../src/beginner-studio/context/StudioContext.jsx', () => ({useStudio: jest.fn()}));
jest.mock('../../../src/beginner-studio/context/UploadContext.jsx', () => ({useUpload: jest.fn()}));
jest.mock('../../../src/beginner-studio/context/CameraContext.jsx', () => ({useCamera: jest.fn()}));
jest.mock('../../../src/beginner-studio/hooks/useAiRecorder', () => jest.fn());
jest.mock('../../../src/beginner-studio/components/projects/ProjectCard.jsx', () => ({template}) => template.name);

const K = new Proxy({}, {get: () => '#888888'});
const MPU = {id: 'mpu', moduleId: 'mpu6050', portId: 'I2C1', pin: '8'};
const SIG = 'motion:mpu6050+py';
const WAVE = new Array(24).fill(0).map((_, i) => i % 3);
const CIRCLE = WAVE.map(v => v + 4);
const near = (center, n, offset) => Array.from({length: n}, (_, k) => center.map((v, i) => v + (((k * 7) + i + offset) % 5) * 0.1));

const twoThings = () => addThing(addThing(setKind(null, 'motion'), 'wave', 'Wave'), 'circle', 'Circle');
const taught = () => {
    let ai = twoThings();
    ai = addTake(ai, 'wave', near(WAVE, 10, 0), SIG);
    ai = addTake(ai, 'circle', near(CIRCLE, 10, 1), SIG);
    ai = addTake(ai, 'wave', near(WAVE, 10, 2), SIG);
    ai = addTake(ai, 'circle', near(CIRCLE, 10, 3), SIG);
    return ai;
};

let root;
let studio;
let upload;
let recorder;
let camera;

const render = overrides => {
    studio = Object.assign({
        K,
        view: 'ai',
        setView: jest.fn(),
        ai: null,
        connections: [MPU],
        program: [],
        undo: jest.fn(),
        addBlock: jest.fn(),
        setAiKind: jest.fn(),
        addAiThing: jest.fn(),
        renameAiThing: jest.fn(),
        removeAiThing: jest.fn(),
        toggleAiKnown: jest.fn(),
        clearAiThing: jest.fn(),
        clearAiExamples: jest.fn(),
        addAiTake: jest.fn(),
        setAiBusy: jest.fn(),
        selectModule: jest.fn(),
        connectToPort: jest.fn()
    }, overrides && overrides.studio);
    upload = Object.assign({
        supported: true,
        connected: true,
        busy: false,
        phase: 'idle',
        message: '',
        progress: null,
        update: {phase: 'idle', message: '', progress: null},
        teaching: false,
        readyFailed: false,
        prepare: jest.fn(),
        getReady: jest.fn(),
        uploadRecorder: jest.fn()
    }, overrides && overrides.upload);
    recorder = Object.assign({
        board: 'ready',
        level: 0,
        latest: null,
        recording: null,
        record: jest.fn(),
        stop: jest.fn()
    }, overrides && overrides.recorder);
    camera = Object.assign({
        status: 'off', progress: 0, problem: '', stream: null, latest: null, answer: null, start: jest.fn(), stop: jest.fn(), look: jest.fn()
    }, overrides && overrides.camera);
    useCamera.mockReturnValue(camera);
    useStudio.mockReturnValue(studio);
    useUpload.mockReturnValue(upload);
    useAiRecorder.mockReturnValue(recorder);
    act(() => {
        ReactDOM.render(<AiView />, root);
    });
};

const click = el => act(() => {
    el.dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const button = text => [...root.querySelectorAll('button')].find(b => b.textContent.indexOf(text) === 0);

beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    act(() => {
        ReactDOM.unmountComponentAtNode(root);
    });
    root.remove();
    jest.clearAllMocks();
});

const card = name => root.querySelector(`[data-thing="${name}"]`);
const inCard = (name, text) => [...card(name).querySelectorAll('button')].find(b => b.textContent.indexOf(text) === 0 || b.getAttribute('aria-label') === text);
const nameOf = name => card(name).querySelector('input');
const type = (input, value) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', {bubbles: true}));
});
const lit = () => [...root.querySelectorAll('[data-answer="on"]')].map(e => e.textContent);

describe('Edge AI page', () => {
    test('shows nothing on other pages', () => {
        render({studio: {view: 'build'}});
        expect(root.innerHTML).toBe('');
    });

    test('asks one thing first: what to learn', () => {
        render({studio: {connections: []}});
        expect(root.textContent).toContain('What should your board learn?');
        expect(button('Motion').textContent).toContain('Studio adds the motion sensor for you');
        expect(button('Sensors').textContent).toContain('Needs a sensor on the board');
        expect(root.textContent).toContain('Magic Wand');
        expect(root.querySelector('input')).toBeNull();
        expect(root.textContent).not.toContain('Get your board ready');
    });

    test('the camera needs no part and no board', () => {
        render({studio: {connections: []}});
        expect(button('Camera').textContent).toContain('No part needed');
        click(button('Camera'));
        expect(root.textContent).toContain('What should the camera look for?');
        click(button('Hand'));
        expect(studio.setAiKind).toHaveBeenCalledWith('camera', 'hand');
        expect(studio.selectModule).not.toHaveBeenCalled();
        const ids = ['a', 'b'];
        const ai = startKind(null, 'camera', () => ids.shift(), 'hand');
        render({studio: {ai, connections: []}, upload: {connected: false}, recorder: {board: 'off'}});
        expect(useAiRecorder.mock.calls[useAiRecorder.mock.calls.length - 1][0].active).toBe(false);
        expect(root.textContent).toContain('The pictures stay on this computer');
        expect(inCard('Thumbs up', 'Record').disabled).toBe(true);
        click(button('Turn on my camera'));
        expect(camera.start).toHaveBeenCalled();
        render({studio: {ai, connections: []}, upload: {connected: false, busy: true}, camera: {status: 'on'}});
        expect(root.textContent).toContain('Your camera is on');
        expect(inCard('Thumbs up', 'Record').disabled).toBe(false);
    });

    test('picking Motion also plugs the motion sensor in', () => {
        render({studio: {connections: []}});
        click(button('Motion'));
        expect(studio.setAiKind).toHaveBeenCalledWith('motion', undefined);
        expect(studio.selectModule).toHaveBeenCalledWith('mpu6050');
        expect(studio.connectToPort).toHaveBeenCalledWith('I2C1');
    });

    test('Sensors without a sensor points to Build', () => {
        render({studio: {ai: setKind(null, 'sensors'), connections: []}});
        click(button('Open Build'));
        expect(studio.setView).toHaveBeenCalledWith('build');
        expect(studio.selectModule).not.toHaveBeenCalled();
    });

    test('one button connects the board and gets it ready to learn', () => {
        render({studio: {ai: twoThings()}, upload: {connected: false}, recorder: {board: 'off'}});
        expect(upload.prepare).toHaveBeenCalled();
        expect(root.textContent).toContain('I2C1');
        expect(root.textContent).toContain('USB JTAG');
        expect(inCard('Wave', 'Record').disabled).toBe(true);
        click(button('Connect my board'));
        expect(upload.uploadRecorder).toHaveBeenCalledWith('motion');
    });

    test('listens only while the board is free', () => {
        render({studio: {ai: twoThings()}, recorder: {board: 'waiting'}});
        expect(useAiRecorder.mock.calls[0][0]).toEqual(expect.objectContaining({active: true, kind: 'motion', sig: SIG, count: 24}));
        render({studio: {ai: twoThings()}, upload: {busy: true, phase: 'uploading', message: 'Sending your program 40%', progress: 40, teaching: true}});
        expect(useAiRecorder.mock.calls[useAiRecorder.mock.calls.length - 1][0].active).toBe(false);
        expect(root.textContent).toContain('Sending to your board…');
        expect(button('Start teaching')).toBeUndefined();
    });

    test('a new board is made ready right here', () => {
        render({studio: {ai: twoThings()}, recorder: {board: 'waiting'}, upload: {phase: 'error', teaching: true, message: 'This board does not have MicroPython yet.'}});
        expect(root.querySelector('[role="alert"]').textContent).toContain('Your board is new to Studio');
        click(button('Get my board ready'));
        expect(upload.getReady).toHaveBeenCalled();
    });

    test('an error of the program is not shown as one of the recorder', () => {
        render({studio: {ai: twoThings()}, recorder: {board: 'silent'}, upload: {phase: 'error', message: 'Your program stopped: NameError'}});
        expect(root.querySelector('[role="alert"]')).toBeNull();
        expect(button('Start teaching')).toBeDefined();
    });

    test('each thing has its own Record button, up to the room it has left', () => {
        render({studio: {ai: twoThings()}});
        click(inCard('Circle', 'Record'));
        expect(recorder.record).toHaveBeenCalledWith('circle', 40);
        render({studio: {ai: twoThings()}, recorder: {recording: {thing: 'wave', got: 3, target: 10}}});
        expect(card('Wave').textContent).toContain('● Recording 3 of 10');
        expect(card('Circle').textContent).toContain('0 of 10 examples');
        expect(inCard('Circle', 'Record').disabled).toBe(true);
        click(inCard('Wave', 'Stop'));
        expect(recorder.stop).toHaveBeenCalled();
    });

    test('a name is changed in place; a bad one says why and is not saved', () => {
        render({studio: {ai: twoThings()}});
        const field = nameOf('Wave');
        type(field, 'circle');
        act(() => {
            field.dispatchEvent(new FocusEvent('focusout', {bubbles: true}));
            field.dispatchEvent(new FocusEvent('blur'));
        });
        expect(card('Wave').textContent).toContain('You already have “Circle”.');
        expect(studio.renameAiThing).not.toHaveBeenCalled();
        type(field, ' Punch ');
        act(() => {
            field.dispatchEvent(new FocusEvent('focusout', {bubbles: true}));
            field.dispatchEvent(new FocusEvent('blur'));
        });
        expect(studio.renameAiThing).toHaveBeenCalledWith('wave', 'Punch');
    });

    test('adds a thing that already has a name', () => {
        render({studio: {ai: twoThings()}});
        click(button('+ Add a move'));
        expect(studio.addAiThing).toHaveBeenCalledWith('Shake');
    });

    test('tries the taught AI on the latest move and adds it to the program', () => {
        render({studio: {ai: taught()}, recorder: {latest: {f: WAVE, at: Date.now()}}});
        expect(root.textContent).toContain('it got 40 of 40 right');
        expect(lit()).toEqual(['Wave']);
        expect(root.querySelector('[role="status"][aria-live]').textContent).toBe('The AI thinks it is: Wave');
        click(button('Use it in my program'));
        expect(studio.addBlock).toHaveBeenCalledWith('if_then', {params: {sensor: 'aiAnswer', op: 'is', value: 'wave'}});
        expect(studio.setView).toHaveBeenCalledWith('code');
    });

    test('a move from a while ago fades back to Nothing', () => {
        render({studio: {ai: taught()}, recorder: {latest: {f: CIRCLE, at: Date.now() - 10000}}});
        expect(lit()).toEqual(['Nothing']);
    });

    test('what it learned can be used without a board', () => {
        render({studio: {ai: taught()}, upload: {connected: false}, recorder: {board: 'off'}});
        expect(lit()).toEqual([]);
        expect(root.querySelector('[aria-current="step"]').getAttribute('aria-label')).toBe('Try it and use it');
        expect(button('Use it in my program')).toBeDefined();
    });

    test('examples made with other parts must be cleared, with a way back', () => {
        const ai = Object.assign(taught(), {sig: 'motion:old'});
        render({studio: {ai}});
        expect(root.textContent).toContain('Your parts changed since you recorded');
        click(button('Clear the old examples'));
        expect(studio.clearAiExamples).toHaveBeenCalled();
        click(button('Undo'));
        expect(studio.undo).toHaveBeenCalled();
    });

    test('removing a thing can be undone', () => {
        render({studio: {ai: twoThings()}});
        click(inCard('Wave', 'Remove “Wave”'));
        expect(studio.removeAiThing).toHaveBeenCalledWith('wave');
        expect(root.textContent).toContain('Removed “Wave”.');
        click(button('Undo'));
        expect(studio.undo).toHaveBeenCalled();
    });

    test('changing the kind can be looked at and left again', () => {
        render({studio: {ai: taught()}});
        click(button('Change'));
        expect(root.textContent).toContain('What should your board learn?');
        click(button('Go back'));
        expect(studio.setAiKind).not.toHaveBeenCalled();
        expect(card('Wave')).not.toBeNull();
        click(button('Change'));
        click(button('Sensors'));
        expect(studio.setAiKind).toHaveBeenCalledWith('sensors', undefined);
        expect(root.textContent).toContain('Switched, so the old examples were cleared.');
    });

    describe('a camera that knows its things already', () => {
        const start = look => {
            let n = 0;
            return startKind(null, 'camera', () => `t${++n}`, look);
        };
        const led = {id: 'l', moduleId: 'led', portId: 'D1'};

        test('is picked with chips instead of examples, and works right away', () => {
            render({studio: {ai: start('colour'), connections: [led]}, camera: {status: 'on', answer: 'green'}});
            expect(root.textContent).toContain('Pick what it should look for');
            expect(root.textContent).not.toContain('Record');
            expect(button('Green').getAttribute('aria-pressed')).toBe('true');
            click(button('Yellow'));
            expect(studio.toggleAiKnown).toHaveBeenCalledWith('yellow');
            expect(lit()).toEqual(['Green']);
            click(button('Use it in my program'));
            expect(studio.addBlock.mock.calls[0][1].params).toEqual({sensor: 'aiAnswer', op: 'is', value: 'red'});
        });

        test('one click makes the light follow it', () => {
            render({studio: {ai: start('hand'), connections: [led]}, camera: {status: 'on', answer: 'nothing'}});
            click(button('Dim the light with it'));
            expect(studio.addBlock.mock.calls[0][0]).toBe('set_brightness');
            expect(studio.addBlock.mock.calls[0][1]).toMatchObject({cid: 'l', params: {brightnessVar: 'cameraY'}});
            expect(studio.setView).toHaveBeenCalledWith('code');
        });

        test('words are typed in, English only', () => {
            render({studio: {ai: start('text'), connections: []}, camera: {status: 'on', answer: 'nothing'}});
            expect(lit()).toEqual(['No word']);
            const field = root.querySelector('input[aria-label="Another word"]');
            const add = () => click([...root.querySelectorAll('button')].find(b => b.textContent === 'Add'));
            type(field, 'ഹലോ');
            add();
            expect(root.querySelector('[role="alert"]').textContent).toBe('Use English letters and numbers only.');
            type(field, 'Hello');
            add();
            expect(studio.addAiThing).toHaveBeenCalledWith('Hello');
        });

        test('Change goes to the other looks, and back again', () => {
            render({studio: {ai: start('shape'), connections: []}});
            click(button('Change'));
            expect(root.textContent).toContain('What should the camera look for?');
            click(button('Go back'));
            expect(root.textContent).toContain('Edge AI: Shape');
            expect(studio.setAiKind).not.toHaveBeenCalled();
        });
    });
});
