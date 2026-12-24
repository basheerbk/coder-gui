import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import GuideLine from '../../../src/beginner-studio/components/layout/GuideLine.jsx';
import NotSavedNote from '../../../src/beginner-studio/components/layout/NotSavedNote.jsx';
import MyProjectsDialog, {whenUsed} from '../../../src/beginner-studio/components/projects/MyProjectsDialog.jsx';
import StartView from '../../../src/beginner-studio/components/projects/StartView.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {listProjects, projectFile, readBox, readProjectFile} from '../../../src/beginner-studio/domain/autosave';
import {BOX_PARTS, makeable, partsFor} from '../../../src/beginner-studio/domain/box';
import {plugSentence, programSentence} from '../../../src/beginner-studio/domain/guide';
import {TEMPLATES, templateById} from '../../../src/beginner-studio/domain/templates';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));

const EMAIL = 'kid@school.org';
const FIRST = `tb_beginner_project:${EMAIL}`;
const LED = {id: 'led1', moduleId: 'led', portId: 'D1', pin: '17', offsetX: 0, offsetY: 0};

let data;
let full;
let clock;
const realNow = Date.now;
beforeEach(() => {
    data = {};
    full = false;
    clock = 1000;
    Date.now = () => ++clock;
    Object.defineProperty(window, 'localStorage', {
        value: {
            getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
            setItem: (k, v) => {
                if (full) {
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
    jest.useFakeTimers();
});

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
        ReactDOM.render(
            <StudioProvider user={{email: EMAIL}}>
                <UploadProvider>
                    <Probe />
                    <NotSavedNote />
                    <GuideLine />
                    {/* the page shows it only on "start" */}
                    <StartView />
                    <MyProjectsDialog />
                </UploadProvider>
            </StudioProvider>, root);
    });
};
const close = () => {
    if (root) {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        root.remove();
        root = null;
    }
};
afterEach(() => {
    close();
    jest.useRealTimers();
    Date.now = realNow;
});
const later = () => act(() => {
    jest.runTimersToTime(600);
});
const names = () => listProjects(EMAIL).map(p => p.name);
const button = label => [...document.querySelectorAll('button')]
    .find(b => (b.getAttribute('aria-label') || b.textContent) === label);
const press = label => act(() => {
    button(label).dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const plugLed = () => {
    act(() => studio.selectModule('led'));
    act(() => studio.connectToPort('D1'));
};

describe('several projects', () => {
    test('the one project of before is taken over once, and stays where it was', () => {
        const text = JSON.stringify({v: 1, savedAt: 5, board: 'tinkerbit-s3', projectName: 'Night light', connections: [LED], program: []});
        data[FIRST] = text;
        open();
        expect([studio.projectName, studio.view, studio.connections.length]).toEqual(['Night light', 'build', 1]);
        act(() => studio.setProjectName('Moon'));
        later();
        close();
        open();
        expect(studio.projectName).toBe('Moon');
        expect(names()).toEqual(['Moon']);
        expect(data[FIRST]).toBe(text);
    });

    test('a ready-made project never takes the place of the student\'s own', () => {
        open();
        expect(studio.view).toBe('start');
        act(() => studio.newProject());
        plugLed();
        act(() => studio.setProjectName('Mine'));
        // At once, before the autosave had its moment.
        act(() => studio.loadTemplate('button-lamp'));
        expect(studio.projectName).toBe('Button Lamp');
        expect(names()).toContain('Mine');
        later();
        // Looked at but not touched: it does not fill up the list.
        act(() => studio.loadTemplate('led-blink'));
        later();
        expect(names().sort()).toEqual(['LED Blink', 'Mine']);
        act(() => studio.setProjectName('My blink'));
        act(() => {
            studio.openSaved(listProjects(EMAIL).find(p => p.name === 'Mine').id);
        });
        expect([studio.projectName, studio.connections.length]).toEqual(['Mine', 1]);
        expect(names().sort()).toEqual(['Mine', 'My blink']);
        act(() => studio.undo());
        // Undo does not reach into the other project.
        expect(studio.projectName).toBe('Mine');
        expect(studio.connections.length).toBe(1);
    });

    test('two tabs with the same project keep the work of both; closing one without changes writes nothing', () => {
        open();
        act(() => studio.newProject());
        plugLed();
        later();
        const place = Object.keys(data).find(k => k.indexOf('tb_beginner_saved') === 0);
        const other = JSON.stringify(Object.assign(JSON.parse(data[place]), {savedAt: 9999, projectName: 'From the other tab'}));
        data[place] = other;
        window.dispatchEvent(new Event('pagehide'));
        expect(data[place]).toBe(other);
        act(() => studio.setProjectName('From this tab'));
        later();
        expect(data[place]).toBe(other);
        expect(names().sort()).toEqual(['From the other tab', 'From this tab (copy)']);
        act(() => studio.setProjectName('Mine'));
        later();
        expect(names().sort()).toEqual(['From the other tab', 'Mine']);
    });

    test('when the browser is full it asks before anything is lost', () => {
        open();
        act(() => studio.newProject());
        plugLed();
        full = true;
        const asked = [];
        window.confirm = text => {
            asked.push(text);
            return false;
        };
        act(() => studio.loadTemplate('led-blink'));
        expect(asked[0]).toMatch(/no room to save “My Project”/);
        expect([studio.projectName, studio.connections.length]).toEqual(['My Project', 1]);
    });

    test('when the browser is full the page says so, until there is room again', () => {
        const note = () => (root.querySelector('[role="alert"]') || {textContent: ''}).textContent;
        open();
        act(() => studio.newProject());
        plugLed();
        later();
        expect(note()).toBe('');
        full = true;
        act(() => studio.setProjectName('Big one'));
        later();
        expect(note()).toContain('Your work is not being saved.');
        press('Open My projects');
        expect(document.querySelector('[role="dialog"]').textContent).toContain('“Big one” is not saved.');
        expect(button('Save it to a file')).toBeTruthy();
        act(() => studio.setShowMyProjects(false));
        full = false;
        act(() => studio.setProjectName('Big one!'));
        later();
        expect(note()).toBe('');
        expect(names()).toEqual(['Big one!']);
    });

    test('two of the same name can be told apart, and a look at a ready-made one leaves nothing, also after a reload', () => {
        open();
        act(() => studio.loadTemplate('button-lamp'));
        act(() => studio.addBlock('wait', {params: {seconds: 1}}));
        act(() => studio.loadTemplate('button-lamp'));
        expect(studio.projectName).toBe('Button Lamp 2');
        later();
        close();
        open();
        expect(studio.projectName).toBe('Button Lamp 2');
        act(() => studio.newProject());
        expect(names()).toEqual(['Button Lamp']);
        plugLed();
        act(() => studio.newProject());
        expect(studio.projectName).toBe('My Project 2');
    });

    test('My projects lists, deletes only after asking, and starts a new one', () => {
        open();
        act(() => studio.newProject());
        plugLed();
        act(() => studio.setProjectName('One'));
        act(() => studio.newProject());
        plugLed();
        act(() => studio.setProjectName('Two'));
        act(() => studio.setShowMyProjects(true));
        const dialog = () => document.querySelector('[role="dialog"]').textContent;
        expect(dialog()).toMatch(/Two.*Open now · 1 part · 1 block.*One/);
        press('Delete One');
        expect(names().sort()).toEqual(['One', 'Two']);
        press('Keep it');
        press('Delete One');
        press('Delete');
        expect(names()).toEqual(['Two']);
        expect(dialog()).not.toContain('One');
        press('Open Two');
        expect(document.querySelector('[role="dialog"]')).toBeNull();
        act(() => studio.setShowMyProjects(true));
        press('+ New project');
        expect(studio.view).toBe('start');
        expect(studio.projectName).toBe('Two');
    });

    test('a project goes to a file and back, without its Cloud board', () => {
        const lamp = templateById('button-lamp');
        const state = {projectName: 'Lamp: v1/2', connections: lamp.connections, program: lamp.program, ai: null, cloud: {deviceId: 'd1'}};
        const file = projectFile(state);
        expect(file.name).toBe('Lamp  v1 2.tinkerbit');
        expect(file.text).not.toContain('d1"');
        const {project} = readProjectFile(file.text);
        expect(project).toMatchObject({projectName: 'Lamp: v1/2', cloud: null, activeTemplateId: null});
        expect(project.connections.map(c => [c.moduleId, c.portId, c.pin])).toEqual(lamp.connections.map(c => [c.moduleId, c.portId, c.pin]));
        expect(project.program.length).toBe(lamp.program.length);

        open();
        act(() => studio.newProject());
        plugLed();
        act(() => studio.setProjectName('Mine'));
        let problem;
        act(() => {
            problem = studio.openFile(file.text);
        });
        expect([problem, studio.projectName]).toEqual(['', 'Lamp: v1/2']);
        expect(names()).toContain('Mine');
        ['', 'hello', '{"a":1}', file.text.replace('TinkerBit Studio', 'Other')].forEach(text =>
            expect(readProjectFile(text).problem).toMatch(/not a TinkerBit project file/));
        expect(readProjectFile(file.text.replace('tinkerbit-s3', 'maker-esp32')).problem).toMatch(/different version of Studio/);
        const odd = JSON.parse(file.text);
        odd.connections[0].pin = '0"); import os';
        odd.connections.push({id: 'x', moduleId: 'nope', portId: 'D1'}, {id: 'y', moduleId: 'led', portId: 'nope'});
        expect(readProjectFile(JSON.stringify(odd)).project.connections.map(c => c.pin)).toEqual(lamp.connections.map(c => c.pin));
    });

    test('the list says when a project was used', () => {
        const now = new Date(2026, 11, 24, 10, 0).getTime();
        expect(whenUsed(new Date(2026, 11, 24, 0, 5).getTime(), now)).toMatch(/^Today, /);
        expect(whenUsed(new Date(2026, 11, 23, 23, 50).getTime(), now)).toMatch(/^Yesterday, /);
        expect(whenUsed(new Date(2026, 10, 2).getTime(), now)).toMatch(/2026/);
        expect(whenUsed(0, now)).toBe('');
    });
});

describe('the start page', () => {
    test('shows what can be made with the ticked parts, and remembers them', () => {
        open();
        expect(root.textContent).toContain('Or pick a project');
        // Nothing but the wish and three projects until the parts are asked for.
        expect(document.querySelectorAll('[role="checkbox"]')).toHaveLength(0);
        press('Choose by your parts');
        const tick = name => act(() => {
            [...document.querySelectorAll('[role="checkbox"]')].find(b => b.textContent.replace('✓', '') === name)
                .dispatchEvent(new MouseEvent('click', {bubbles: true}));
        });
        tick('LED');
        tick('Button');
        expect(root.textContent).toContain('You can make these');
        expect(root.textContent).toContain('Button Lamp');
        expect(readBox(EMAIL)).toEqual(['led', 'btn']);
        tick('LED');
        expect(readBox(EMAIL)).toEqual(['btn']);
        tick('Button');
        const alone = BOX_PARTS.find(m => !makeable([m.id]).length);
        tick(alone.name);
        expect(root.textContent).toContain('Nothing ready-made for just these parts yet');
        expect(root.textContent).toContain('See all projects');
        press('Done');
        expect(document.querySelectorAll('[role="checkbox"]')).toHaveLength(0);
        expect(button('Your parts (1)')).toBeTruthy();
    });

    test('every ready-made project can be found by its parts', () => {
        const all = BOX_PARTS.map(m => m.id);
        expect(all).not.toContain('cloud');
        const none = TEMPLATES.filter(t => !partsFor(t).length).map(t => t.id);
        expect(makeable(all).length).toBe(TEMPLATES.length - none.length);
        expect(makeable(['led', 'btn'])[0].id).toBe('button-lamp');
        makeable(['led', 'btn']).forEach(t => partsFor(t).forEach(id => expect(['led', 'btn']).toContain(id)));
        expect(makeable([])).toEqual([]);
    });
});

describe('the guide line', () => {
    test('says what to plug in, and reads the program as a sentence', () => {
        const lamp = templateById('button-lamp');
        expect(plugSentence(lamp.connections)).toBe('plug the Button into D1 and the LED into D2.');
        expect(programSentence(lamp.program, lamp.connections, null)).toBe('when the Button is pressed, the LED turns on for 0.3 seconds.');
        expect(programSentence([], lamp.connections, null)).toBe('');
    });

    test('has a sentence without gaps for every ready-made project', () => {
        const odd = TEMPLATES.map(t => [t.id, plugSentence(t.connections), programSentence(t.program, t.connections, t.ai)])
            .filter(([, plug, sentence]) => !plug || !sentence || /undefined|null|NaN|\s\s|\[object/.test(plug + sentence));
        expect(odd).toEqual([]);
    });

    test('says when a block has lost its part', () => {
        const guide = () => root.querySelector('[data-guide]').textContent;
        open();
        const text = JSON.stringify(Object.assign(JSON.parse(projectFile(Object.assign({ai: null}, templateById('button-lamp'), {projectName: 'Odd'})).text), {connections: []}));
        act(() => {
            studio.openFile(text);
        });
        act(() => studio.setView('code'));
        expect(guide()).toContain('A part is missing:');
    });

    test('goes along from an empty board to the code', () => {
        const guide = () => root.querySelector('[data-guide]').textContent;
        open();
        expect(root.querySelector('[data-guide]')).toBeNull();
        act(() => studio.newProject());
        expect(guide()).toContain('Start here: pick a part');
        act(() => studio.selectModule('led'));
        expect(guide()).toContain('Click a glowing jack to plug in the LED.');
        press('Cancel');
        expect(studio.selectedModule).toBeNull();
        plugLed();
        expect(guide()).toContain('Do this on your real board: plug the LED into D1.');
        press('Done, show the code');
        // A new part brings its first block along.
        expect(guide()).toContain('Read it like a sentence: the LED turns on.');
        act(() => studio.clearProgram());
        expect(guide()).toContain('Drag a block');
        act(() => studio.addBlock('blink', {cid: studio.connections[0].id}));
        expect(guide()).toMatch(/Read it like a sentence: the LED blinks/);
        press('Next: run it');
        expect(studio.view).toBe('run');
        // This test browser has no USB.
        expect(guide()).toContain('Open Studio in Chrome or Edge.');
    });
});
