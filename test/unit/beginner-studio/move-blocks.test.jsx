import React, {useState} from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import CodeView from '../../../src/beginner-studio/components/code/CodeView.jsx';
import Modal from '../../../src/beginner-studio/components/shared/Modal.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {insertBlock, moveBlock, placeOf, stepBlock} from '../../../src/beginner-studio/domain/tree';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));
jest.mock('../../../src/beginner-studio/components/code/LiveCodePanel.jsx', () => ({default: () => null, __esModule: true}));

// This test browser is too old to know closest().
if (!window.Element.prototype.closest) {
    window.Element.prototype.closest = function (selector) {
        let el = this;
        while (el && el.nodeType === 1 && !el.matches(selector)) {
            el = el.parentNode;
        }
        return el && el.nodeType === 1 ? el : null;
    };
}
// After a drag, one click is ignored until the browser had a moment.
const moment = () => new Promise(resolve => setTimeout(resolve, 5));

const b = (uid, children, elseChildren) => ({
    uid, type: children ? 'if_then' : 'wait', cid: null, params: {}, children: children || [], elseChildren: elseChildren || []
});
/** a b(c d | e) f */
const program = () => [b('a'), b('b', [b('c'), b('d')], [b('e')]), b('f')];
const show = list => list.map(x => (x.type === 'if_then' ?
    `${x.uid}(${show(x.children)}|${show(x.elseChildren)})` : x.uid)).join(' ');

describe('moving a block in the program', () => {
    test('to another place, into a lane and out of it', () => {
        expect(show(moveBlock(program(), 'f', {beforeId: 'a'}))).toBe('f a b(c d|e)');
        expect(show(moveBlock(program(), 'a', {parentId: 'b', branch: 'children', beforeId: 'd'}))).toBe('b(c a d|e) f');
        expect(show(moveBlock(program(), 'a', {parentId: 'b', branch: 'else'}))).toBe('b(c d|e a) f');
        expect(show(moveBlock(program(), 'e', {beforeId: 'b'}))).toBe('a e b(c d|) f');
        expect(show(moveBlock(program(), 'b', {}))).toBe('a f b(c d|e)');
    });

    test('nothing changes, and there is nothing to undo, when it stays where it is or would go inside itself', () => {
        const p = program();
        expect(moveBlock(p, 'a', {beforeId: 'b'})).toBe(p);
        expect(moveBlock(p, 'a', {beforeId: 'a'})).toBe(p);
        expect(moveBlock(p, 'f', {})).toBe(p);
        expect(moveBlock(p, 'd', {parentId: 'b', branch: 'children'})).toBe(p);
        expect(moveBlock(p, 'b', {parentId: 'b', branch: 'else'})).toBe(p);
        expect(moveBlock(p, 'gone', {})).toBe(p);
        const deep = [b('x', [b('y', [])]), b('z')];
        expect(moveBlock(deep, 'x', {parentId: 'y', branch: 'children'})).toBe(deep);
    });

    test('one step at a time, and out of a lane at its end', () => {
        const step = (id, up) => show(stepBlock(program(), id, up));
        expect(step('b', true)).toBe('b(c d|e) a f');
        expect(step('a', false)).toBe('b(c d|e) a f');
        expect(step('d', true)).toBe('a b(d c|e) f');
        expect(step('c', true)).toBe('a c b(d|e) f');
        expect(step('d', false)).toBe('a b(c|e) d f');
        const p = program();
        expect(stepBlock(p, 'a', true)).toBe(p);
        expect(stepBlock(p, 'f', false)).toBe(p);
        expect(stepBlock(p, 'gone', false)).toBe(p);
    });

    test('a new block goes where it was dropped; never lost when that place is gone', () => {
        expect(show(insertBlock(program(), b('n'), {parentId: 'b', branch: 'children', beforeId: 'c'}))).toBe('a b(n c d|e) f');
        expect(show(insertBlock(program(), b('n'), {beforeId: 'gone'}))).toBe('a b(c d|e) f n');
        expect(show(insertBlock(program(), b('n'), {parentId: 'gone', beforeId: 'c'}))).toBe('a b(c d|e) f n');
        expect(placeOf(program(), 'e')).toMatchObject({parentId: 'b', branch: 'else', index: 0});
        expect(placeOf(program(), 'gone')).toBe(null);
    });
});

describe('in the Code tab', () => {
    let host;
    let studio;
    let under;
    const Watch = () => {
        studio = useStudio();
        return null;
    };
    const types = (list = studio.program) => list.map(x => (x.children.length ? `${x.type}[${types(x.children)}]` : x.type)).join(' ');
    const at = uid => host.querySelector(`[data-block="${uid}"]`);
    const fire = (el, type, x, y, more) => act(() => {
        el.dispatchEvent(Object.assign(new MouseEvent(type, {bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0}), more));
    });
    const line = () => host.querySelectorAll('[data-drop-line]').length;
    const chip = text => Array.from(host.querySelectorAll('aside button')).find(x => x.textContent === text);

    beforeEach(() => {
        host = document.createElement('div');
        document.body.appendChild(host);
        act(() => {
            ReactDOM.render(<StudioProvider user={null}><Watch /><CodeView /></StudioProvider>, host);
        });
        act(() => studio.setBlockPaletteCategory('control'));
        ['wait', 'repeat', 'serial_print'].forEach(type => act(() => studio.addBlock(type, {params: {seconds: 1, count: 2, text: 'hi'}})));
        // Every block is 40 high, one under the other, as the page has no layout here.
        const real = window.HTMLElement.prototype.getBoundingClientRect;
        window.HTMLElement.prototype.getBoundingClientRect = function () {
            const uid = this.getAttribute('data-block');
            const i = uid ? studio.program.findIndex(x => x.uid === uid) : -1;
            return i === -1 ? real.call(this) : {top: i * 60, height: 40, bottom: (i * 60) + 40, left: 0, right: 300};
        };
        under = null;
        document.elementFromPoint = () => under;
    });

    afterEach(() => {
        ReactDOM.unmountComponentAtNode(host);
        document.body.removeChild(host);
        delete document.elementFromPoint;
        delete window.HTMLElement.prototype.getBoundingClientRect;
        return moment();
    });

    test('drag a block to another place: a line shows where it goes, and Undo takes it back', () => {
        const [first, , last] = studio.program;
        under = host.querySelector('[data-lane=""]');
        fire(at(last.uid).querySelector('.tb-grip'), 'pointerdown', 10, 130);
        expect(line()).toBe(0);
        fire(window, 'pointermove', 12, 5);
        expect(line()).toBe(1);
        expect(at(first.uid).querySelector('[data-drop-line]')).toBeTruthy();
        fire(window, 'pointerup', 12, 5);
        expect(types()).toBe('serial_print wait repeat');
        expect(line()).toBe(0);
        expect(document.body.style.cursor).toBe('');
        act(() => studio.undo());
        expect(types()).toBe('wait repeat serial_print');
        act(() => studio.undo());
        expect(types()).toBe('wait repeat');
        act(() => studio.redo());
        expect(types()).toBe('wait repeat serial_print');
    });

    test('drop it inside a repeat, and never inside itself', () => {
        const [first, repeat] = studio.program;
        const lane = at(repeat.uid).querySelector(`[data-lane="${repeat.uid}"]`);
        under = lane;
        fire(at(first.uid).querySelector('.tb-block'), 'pointerdown', 10, 10);
        fire(window, 'pointermove', 40, 80);
        expect(lane.textContent).toContain('Drop it here');
        fire(window, 'pointerup', 40, 80);
        expect(types()).toBe('repeat[wait] serial_print');

        under = host.querySelector(`[data-lane="${repeat.uid}"]`);
        fire(at(repeat.uid).querySelector('.tb-block'), 'pointerdown', 10, 10);
        fire(window, 'pointermove', 40, 500);
        fire(window, 'pointerup', 40, 500);
        expect(types()).toBe('serial_print repeat[wait]');
    });

    test('drag a new block from the list between two others; a click still adds it at the end', async () => {
        under = host.querySelector('[data-lane=""]');
        fire(chip('If ... then') || chip('If … then'), 'pointerdown', 5, 5);
        fire(window, 'pointermove', 200, 65);
        fire(window, 'pointerup', 200, 65);
        expect(types()).toBe('wait if_then repeat serial_print');
        await moment();
        fire(chip('Wait'), 'pointerdown', 5, 5);
        fire(window, 'pointermove', 6, 6);
        fire(window, 'pointerup', 6, 6);
        act(() => chip('Wait').click());
        expect(types()).toBe('wait if_then repeat serial_print wait');
    });

    test('Escape, or letting go outside the program, changes nothing', () => {
        const before = studio.program;
        const block = at(before[0].uid).querySelector('.tb-block');
        under = host.querySelector('[data-lane=""]');
        fire(block, 'pointerdown', 10, 10);
        fire(window, 'pointermove', 10, 170);
        act(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
        });
        fire(window, 'pointerup', 10, 170);
        expect(studio.program).toBe(before);
        under = host.querySelector('aside');
        fire(block, 'pointerdown', 10, 10);
        fire(window, 'pointermove', 10, 170);
        expect(line()).toBe(0);
        fire(window, 'pointerup', 10, 170);
        expect(studio.program).toBe(before);
    });

    test('typing in a block does not drag it, and a finger on a block scrolls', () => {
        const before = studio.program;
        const block = at(before[0].uid);
        under = host.querySelector('[data-lane=""]');
        [[block.querySelector('input'), {}], [block.querySelector('.tb-block'), {pointerType: 'touch'}]].forEach(([el, more]) => {
            fire(el, 'pointerdown', 10, 10, more);
            fire(window, 'pointermove', 10, 170, more);
            fire(window, 'pointerup', 10, 170, more);
        });
        expect(studio.program).toBe(before);
    });

    test('the arrows move a block too, and only where there is room', () => {
        const [first, , last] = studio.program;
        const tool = (uid, label) => host.querySelector(`[data-tools="${uid}"] [aria-label="${label}"]`);
        expect(tool(first.uid, 'Move block up')).toBe(null);
        expect(tool(last.uid, 'Move block down')).toBe(null);
        act(() => tool(first.uid, 'Move block down').click());
        expect(types()).toBe('repeat wait serial_print');
        act(() => tool(last.uid, 'Move block up').click());
        expect(types()).toBe('repeat serial_print wait');
    });
});

test('Escape closes a window', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const Page = () => {
        const [open, setOpen] = useState(true);
        return open ? <Modal title="A window" onClose={() => setOpen(false)}>{'Hello'}</Modal> : null;
    };
    act(() => {
        ReactDOM.render(<StudioProvider user={null}><Page /></StudioProvider>, host);
    });
    expect(host.textContent).toContain('Hello');
    act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: 'a'}));
    });
    expect(host.textContent).toContain('Hello');
    act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    });
    expect(host.textContent).toBe('');
    ReactDOM.unmountComponentAtNode(host);
    document.body.removeChild(host);
});
