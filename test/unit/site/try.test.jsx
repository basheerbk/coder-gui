import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {PORTS} from '../../../src/beginner-studio/domain/ports';
import {TEMPLATES} from '../../../src/beginner-studio/domain/templates';
import {keepIdea, takeIdea} from '../../../src/lib/home-idea';
import Landing from '../../../src/site/landing/app.jsx';
import {IDEAS} from '../../../src/site/landing/sections/Hero.jsx';
import {PROJECTS} from '../../../src/site/landing/sections/Projects.jsx';
import {fromTemplate, fromWish} from '../../../src/site/landing/try/board.jsx';

let root;
let store;

const waitForBoard = async () => {
    for (let i = 0; i < 50 && !root.querySelector('.tb-try-board'); i++) {
        await act(async () => { // eslint-disable-line no-await-in-loop
            await new Promise(resolve => setTimeout(resolve, 10));
        });
    }
};
const open = async () => {
    act(() => {
        ReactDOM.render(<Landing />, root);
    });
    await waitForBoard();
};
const link = hash => Object.defineProperty(window.location, 'hash', {value: hash, configurable: true});
const click = el => act(() => {
    el.dispatchEvent(new window.MouseEvent('click', {bubbles: true, cancelable: true}));
});
const button = text => Array.from(root.querySelectorAll('button')).find(el => el.textContent.includes(text));
const plugs = () => Array.from(root.querySelectorAll('.tb-try-plugs li')).map(li => li.textContent);
const say = text => {
    const input = root.querySelector('#tryIdea');
    act(() => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, text);
        input.dispatchEvent(new window.Event('input', {bubbles: true}));
    });
    act(() => {
        root.querySelector('.tb-try-form').dispatchEvent(new window.Event('submit', {bubbles: true, cancelable: true}));
    });
};

beforeEach(() => {
    store = {};
    Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => (key in store ? store[key] : null),
            setItem: (key, value) => {
                store[key] = value;
            },
            removeItem: key => {
                delete store[key];
            }
        }
    });
    window.fetch = jest.fn();
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    root.remove();
    delete window.localStorage;
    delete window.fetch;
});

describe('Trying an idea on the home page', () => {
    test('shows a first idea on the board, then the one you type, and asks no server', async () => {
        await open();
        expect(plugs()).toEqual([expect.stringMatching(/^Light sensor/), expect.stringMatching(/^LED/)]);
        PORTS.filter(port => port.kind !== 'onboard').forEach(port => (
            expect(root.querySelector(`#sock-${port.id}-body`)).toBeTruthy() // every jack is on the board
        ));
        expect(root.querySelector('#kit').textContent).not.toMatch(/Photo:|Your price/);
        say('open the door when I press the button');
        expect(plugs()).toEqual([expect.stringMatching(/^ButtonD\d$/), expect.stringMatching(/^Servo/)]);
        expect(root.querySelector('.tb-try-says').textContent).toMatch(/button/i);
        expect(window.fetch).not.toHaveBeenCalled();
    });

    test('says so when it does not understand, offers what comes near and keeps the board', async () => {
        await open();
        const before = plugs();
        say('water my plants from my phone');
        expect(root.textContent).toContain('I don’t know how to build that yet');
        expect(plugs()).toEqual(before);
        const near = root.querySelector('.tb-try-ideas button');
        click(near);
        expect(root.textContent).not.toContain('I don’t know how to build that yet');
        expect(root.querySelector('.tb-try-says').textContent.length).toBeGreaterThan(5);
    });

    test('a project card shows on the board, and Studio gets the same project', async () => {
        await open();
        click(button('Smart Dustbin'));
        expect(plugs()).toHaveLength(2);
        // The whole servo is in the picture, not only its circuit board
        const [x, , width] = root.querySelector('.tb-try-board').getAttribute('viewBox').split(' ')
            .map(Number);
        const servo = Array.from(root.querySelectorAll('.tb-try-part image')).find(el => el.getAttribute('width') === '189.5');
        const [, at] = servo.parentNode.getAttribute('transform').match(/translate\(([-\d.]+)/);
        expect(x + width).toBeGreaterThan(Number(at) + 146);
        const toStudio = root.querySelector('.tb-try-open');
        toStudio.addEventListener('click', event => event.preventDefault());
        click(toStudio);
        expect(takeIdea()).toMatchObject({template: 'smart-dustbin', name: 'Smart Dustbin'});
        expect(takeIdea()).toBe(null);
    });

    test('a link from a phone opens its idea here', async () => {
        link('#idea=open%20the%20door%20when%20I%20press%20the%20button');
        await open();
        expect(plugs()).toEqual([expect.stringMatching(/^Button/), expect.stringMatching(/^Servo/)]);
        expect(root.querySelector('#tryIdea').value).toBe('open the door when I press the button');
        ReactDOM.unmountComponentAtNode(root);
        link('#project=no-such-project');
        await open();
        expect(plugs()).toHaveLength(2);
        link('');
    });

    test('an idea waits an hour for the sign-in, not longer', () => {
        keepIdea({wish: IDEAS[0]});
        const saved = JSON.parse(store['tb-home-idea']);
        store['tb-home-idea'] = JSON.stringify(Object.assign(saved, {at: Date.now() - (61 * 60 * 1000)}));
        expect(takeIdea()).toBe(null);
        store['tb-home-idea'] = 'broken';
        expect(takeIdea()).toBe(null);
    });

    test('every example works, and the cards say what Studio says', () => {
        IDEAS.forEach(idea => expect(fromWish(idea).made.plugs.length).toBeGreaterThan(0));
        PROJECTS.forEach(({id, name, parts, text}) => {
            const template = TEMPLATES.find(t => t.id === id);
            expect([template.name, template.description]).toEqual([name, text]);
            expect(template.connections.map(c => c.moduleId)).toEqual(expect.arrayContaining(parts));
            expect(fromTemplate(id).made.plugs.every(plug => plug.picture)).toBe(true);
        });
    });
});
