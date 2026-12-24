import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {connectionBox} from '../../../src/beginner-studio/components/build/ModuleArt.jsx';
import MovedProjectDialog from '../../../src/beginner-studio/components/layout/MovedProjectDialog.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {forgetProject, loadProject, saveProject} from '../../../src/beginner-studio/domain/autosave';
import board from '../../../src/beginner-studio/domain/board';
import {moduleById} from '../../../src/beginner-studio/domain/modules';
import {moveFromOlderBoard} from '../../../src/beginner-studio/domain/olderBoard';
import {isPortCompatible, neededKind, portById} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {createBlock} from '../../../src/beginner-studio/domain/tree';

// The jacks of the Maker ESP32, the board Studio was for before.
const OLDER_JACKS = ['D13', 'D5', '3D', 'A1', 'A2', 'A3', 'A4', 'I2C', 'I2C1', 'MD', 'STEPPER', 'UART', 'ONBOARD'];

const wire = (moduleId, portId, more) => Object.assign({
    id: moduleId, moduleId, portId, pin: 'x', offsetX: 40, offsetY: 7, bendX: 9, bendY: 9
}, more);

const cids = blocks => blocks.reduce((all, b) =>
    all.concat(b.cid ? [b.cid] : [], cids(b.children || []), cids(b.elseChildren || [])), []);

/** Every part is in a jack that takes it, with that jack's pin, and alone unless it is an I2C part. */
const problemsOf = connections => {
    const problems = [];
    connections.forEach((conn, i) => {
        const mod = moduleById(conn.moduleId);
        const port = portById(conn.portId);
        if (!port || conn.pin !== port.pin || !isPortCompatible(port, mod)) {
            problems.push(`${conn.moduleId} in ${conn.portId}`);
        } else if (neededKind(mod) !== 'i2c' && connections.some((c, j) => j !== i && c.portId === conn.portId)) {
            problems.push(`${conn.moduleId} shares ${conn.portId}`);
        }
    });
    return problems;
};

describe('moving a project of the older board', () => {
    test('a part keeps a jack of the same name, and the others go where they fit', () => {
        const connections = [wire('soil', 'A2'), wire('servo', 'D13'), wire('oled', 'I2C')];
        const moved = moveFromOlderBoard({connections, program: []});
        expect(moved.removed).toEqual([]);
        expect(moved.connections.map(c => [c.portId, c.pin])).toEqual([['A2', '2'], ['D1', '17'], ['I2C1', '8']]);
        // The old places of the cards belong to the old picture.
        moved.connections.forEach(c => expect(c).toMatchObject({offsetX: 0, offsetY: 0, bendX: null, bendY: null}));
        expect(connections[2]).toMatchObject({portId: 'I2C', offsetX: 40});
    });

    test('every part of the board finds a place, whichever jack it was in', () => {
        board.parts.forEach(id => OLDER_JACKS.forEach(jack => {
            const {connections, removed} = moveFromOlderBoard({connections: [wire(id, jack)], program: []});
            expect([id, jack, removed, problemsOf(connections)]).toEqual([id, jack, [], []]);
        }));
    });

    test('LEDs and buttons take the jacks the other parts leave, then the ones on the board', () => {
        const leds = [wire('led', 'D13'), wire('btn', 'A1'), wire('led', 'A2', {id: 'led2', n: 2})];
        expect(moveFromOlderBoard({connections: leds, program: []}).connections.map(c => [c.id, c.portId]))
            .toEqual([['led', 'D1'], ['btn', 'D2'], ['led2', 'D3']]);

        const connections = leds.concat(wire('servo', 'D5'), wire('relay', 'A3'), wire('led', 'A4', {id: 'led3', n: 3}));
        const program = ['led', 'led3'].map(cid => createBlock('set_on', {cid, params: {on: true}}));
        const moved = moveFromOlderBoard({connections, program});
        expect(moved.connections.map(c => [c.id, c.portId])).toEqual([
            ['led', 'D3'], ['btn', 'BTN'], ['led2', 'USR'], ['servo', 'D1'], ['relay', 'D2']
        ]);
        expect(moved.removed).toEqual(['LED 3']);
        expect(cids(moved.program)).toEqual(['led']);
    });

    test('parts with no place are taken out with their blocks, also inside an If', () => {
        const connections = [wire('stepper', 'STEPPER'), wire('servo', 'D13')];
        const spin = createBlock('stepper_move', {cid: 'stepper', params: {steps: 100, rpm: 10}});
        const turn = createBlock('set_angle', {cid: 'servo', params: {angle: 90}});
        const program = [createBlock('if_then', {children: [spin, turn], elseChildren: [spin]}), spin];
        const moved = moveFromOlderBoard({connections, program});
        expect(moved.removed).toEqual(['Stepper Motor']);
        expect(moved.connections.map(c => c.id)).toEqual(['servo']);
        expect(cids(moved.program)).toEqual(['servo']);
        expect(generatePython(moved.connections, moved.program)).not.toMatch(/unknown block|not on the board/);
    });

    test('with more parts than jacks, the last ones have no place', () => {
        const connections = ['D13', 'D5', 'A1', 'A2', 'A3'].map((portId, i) =>
            wire('buzzer', portId, {id: `b${i + 1}`, n: i + 1}));
        const moved = moveFromOlderBoard({connections, program: []});
        expect(moved.connections.map(c => [c.id, c.portId])).toEqual([['b1', 'D1'], ['b2', 'D2'], ['b3', 'D3']]);
        expect(moved.removed).toEqual(['Buzzer 4', 'Buzzer 5']);
    });

    test('I2C parts share a jack when both are taken', () => {
        const connections = [wire('oled', 'I2C'), wire('mpu6050', 'I2C'), wire('oled', 'I2C1', {id: 'oled2'})];
        const moved = moveFromOlderBoard({connections, program: []});
        expect(moved.removed).toEqual([]);
        expect(problemsOf(moved.connections)).toEqual([]);
        // The check itself: two parts that are not on the I2C bus may not share.
        const both = ['servo', 'buzzer'].map(id => wire(id, 'D1', {pin: '17'}));
        expect(problemsOf(both)).toEqual(['servo shares D1', 'buzzer shares D1']);
    });
});

const KEY = 'tb_beginner_project:local';
const COPY = 'tb_beginner_project_old:local';
// Its own place, now that there can be several.
const PLACE = 'tb_beginner_saved:local:first1';

/** A project as Studio saved it for the older board: at first without a board, later with its name. */
const doorAlarm = more => JSON.stringify(Object.assign({
    v: 1,
    savedAt: 1,
    projectName: 'My door alarm',
    connections: [
        {id: 'reed1', moduleId: 'reed', portId: 'D13', pin: '33', offsetX: 0, offsetY: 0},
        {id: 'buzz1', moduleId: 'buzzer', portId: 'A1', pin: '4', offsetX: 0, offsetY: 0},
        {id: 'led1', moduleId: 'led', portId: 'A2', pin: '15', offsetX: 0, offsetY: 0}
    ],
    program: [{
        uid: 'if1',
        type: 'if_then',
        cid: null,
        params: {sensor: 'magnetNear', op: 'is', value: 0},
        children: [],
        elseChildren: [
            {uid: 'on1', type: 'set_on', cid: 'buzz1', params: {on: true}, children: [], elseChildren: []},
            {uid: 'on2', type: 'set_on', cid: 'led1', params: {on: true}, children: [], elseChildren: []}
        ]
    }],
    cloud: null,
    activeTemplateId: 'door-alarm',
    ai: null
}, more));

let data;
let refused;
beforeEach(() => {
    data = {};
    refused = null;
    Object.defineProperty(window, 'localStorage', {
        value: {
            getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
            setItem: (k, v) => {
                if (k === refused) {
                    throw new Error('QuotaExceededError');
                }
                data[k] = String(v);
            },
            removeItem: k => {
                delete data[k];
            },
            key: i => Object.keys(data)[i],
            get length () {
                return Object.keys(data).length;
            }
        },
        configurable: true,
        writable: true
    });
});

describe('opening a saved project of the older board', () => {
    [['from before projects named a board', {}], ['that names it', {board: 'maker-esp32'}]].forEach(([which, more]) =>
        test(`one ${which} is moved, and stays in the browser as it was`, () => {
            const saved = doorAlarm(more);
            data[KEY] = saved;
            const project = loadProject(null);
            expect(project).toMatchObject({projectName: 'My door alarm', moved: {removed: ['Reed Switch']}});
            // It is not the ready-made project any more.
            expect(project.activeTemplateId).toBeNull();
            expect(project.connections.map(c => [c.moduleId, c.portId])).toEqual([['buzzer', 'D1'], ['led', 'D2']]);
            expect(cids(project.program)).toEqual(['buzz1', 'led1']);
            expect(data[COPY]).toBe(saved);

            // Saved now, it is a project for this board like any other.
            saveProject(null, project);
            expect(JSON.parse(data[PLACE]).board).toBe(board.id);
            expect(data[KEY]).toBe(saved);
            expect(loadProject(null)).toMatchObject({moved: null, connections: project.connections});
            expect(data[COPY]).toBe(saved);
        }));

    test('one for this board opens as it is', () => {
        const connections = [{id: 's1', moduleId: 'servo', portId: 'D3', pin: '39', offsetX: 12, offsetY: 3}];
        data[KEY] = doorAlarm({board: board.id, connections, activeTemplateId: 'x'});
        expect(loadProject(null)).toMatchObject({connections, activeTemplateId: 'x', moved: null});
        expect(data[COPY]).toBeUndefined();
    });

    test('without parts there is nothing to move or to say', () => {
        data[KEY] = doorAlarm({connections: [], program: []});
        expect(loadProject(null)).toMatchObject({projectName: 'My door alarm', moved: null});
        expect(data[COPY]).toBeUndefined();
    });

    test('one for a board that this Studio does not know is not opened', () => {
        ['some-later-board', null, 7].forEach(id => {
            data[KEY] = doorAlarm({board: id});
            expect(loadProject(null)).toBeNull();
        });
    });

    test('it opens also when the browser has no room for the copy', () => {
        refused = COPY;
        data[KEY] = doorAlarm();
        expect(loadProject(null).moved).toEqual({removed: ['Reed Switch']});
    });

    test('removing the project from a shared computer removes the copy too, but no one else\'s', () => {
        ['a@b.c', 'd@e.f'].forEach(email => {
            data[`tb_beginner_project:${email}`] = doorAlarm();
            loadProject(email);
        });
        forgetProject('A@b.c');
        expect(Object.keys(data).sort()).toEqual(['tb_beginner_last:d@e.f', 'tb_beginner_project:d@e.f',
            'tb_beginner_project_old:d@e.f', 'tb_beginner_saved:d@e.f:first1']);
    });
});

describe('what the student sees', () => {
    let root;
    let studio;

    const Probe = () => {
        studio = useStudio();
        return null;
    };
    const open = () => {
        root = document.createElement('div');
        document.body.appendChild(root);
        act(() => {
            ReactDOM.render(<StudioProvider user={null}><Probe /><MovedProjectDialog /></StudioProvider>, root);
        });
    };
    const close = () => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        root.remove();
    };
    const dialog = () => document.querySelector('[role="dialog"]');
    const press = label => act(() => {
        [...document.querySelectorAll('button')].find(b => b.textContent === label)
            .dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => {
        close();
        jest.useRealTimers();
    });

    test('it says what was taken out, once; the cards do not lie over each other', () => {
        data[KEY] = doorAlarm();
        open();
        const text = dialog().textContent;
        expect(text).toMatch(/older board\. Studio now works only with the TinkerBit ESP32-S3\./);
        expect(text).toMatch(/have no place on it, so they were taken out with their blocks:Reed Switch/);
        expect(text).toMatch(/If a block asks for a sensor now/);
        expect(text).toMatch(/Some parts are in other jacks now/);
        expect(text).not.toMatch(/Buzzer|LED/);
        const boxes = studio.connections.map(c => connectionBox(c, c.offsetX, c.offsetY));
        expect(boxes[0].x + boxes[0].w < boxes[1].x || boxes[1].x + boxes[1].w < boxes[0].x ||
            boxes[0].y + boxes[0].h < boxes[1].y || boxes[1].y + boxes[1].h < boxes[0].y).toBe(true);
        press('OK');
        expect(dialog()).toBeNull();

        act(() => studio.setProjectName('Alarm 2'));
        act(() => {
            jest.runTimersToTime(600);
        });
        expect(JSON.parse(data[PLACE])).toMatchObject({board: board.id, projectName: 'Alarm 2'});
        close();
        open();
        expect(studio.projectName).toBe('Alarm 2');
        expect(dialog()).toBeNull();
    });

    test('when every part has a place it only says that the jacks changed; Escape closes it', () => {
        data[KEY] = doorAlarm({
            connections: [{id: 's1', moduleId: 'servo', portId: 'D13', pin: '33'}],
            program: []
        });
        open();
        expect(dialog().textContent).toMatch(/Some parts are in other jacks now/);
        expect(dialog().textContent).not.toMatch(/no place|asks for a sensor/);
        act(() => {
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        });
        expect(dialog()).toBeNull();
    });

    test('when no part has a place it does not talk about jacks', () => {
        data[KEY] = doorAlarm({
            connections: [{id: 's1', moduleId: 'stepper', portId: 'STEPPER', pin: '13'}],
            program: []
        });
        open();
        expect(dialog().textContent).toMatch(/taken out with their blocks:Stepper Motor/);
        expect(dialog().textContent).not.toMatch(/other jacks/);
    });

    test('a new project, or one for this board, just opens', () => {
        open();
        expect(dialog()).toBeNull();
        close();
        data[KEY] = doorAlarm({board: board.id, connections: [], program: []});
        open();
        expect(studio.projectName).toBe('My door alarm');
        expect(dialog()).toBeNull();
    });
});
