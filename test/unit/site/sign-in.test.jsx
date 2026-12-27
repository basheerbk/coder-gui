import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import SendLink from '../../../src/lib/SendLink.jsx';
import {ideaFromLink, ideaLink, keepIdea, peekIdea, takeIdea} from '../../../src/lib/home-idea';

jest.mock('@microsoft/clarity', () => ({__esModule: true, default: {}}));
global.URLSearchParams = require('url').URLSearchParams;

let store;
let root;

const ORIGIN = 'https://tinkerbit.test';
const at = address => {
    const url = new URL(address, ORIGIN);
    ['origin', 'pathname', 'search', 'hash'].forEach(key => (
        Object.defineProperty(window.location, key, {value: url[key], configurable: true})
    ));
};
const title = address => {
    at(address);
    jest.resetModules();
    const Login = require('../../../src/site/login/app.jsx').default;
    const {render} = require('react-dom');
    const {createElement} = require('react');
    require('react-dom/test-utils').act(() => {
        render(createElement(Login), root);
    });
    const text = root.querySelector('h1').textContent;
    const next = root.querySelector('.google-btn').getAttribute('href');
    require('react-dom').unmountComponentAtNode(root);
    return [text, decodeURIComponent(next.split('next=')[1])];
};

beforeEach(() => {
    at('/');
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
    window.fetch = jest.fn(() => Promise.resolve({ok: false}));
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    root.remove();
    delete window.localStorage;
    delete window.fetch;
    delete navigator.share;
    delete navigator.clipboard;
});

describe('The sign-in page', () => {
    test('says what the sign-in opens', () => {
        expect(title('/login?next=%2Fbeginner')).toEqual(['Sign in to open Studio', '/beginner']);
        expect(title('/login?next=%2Fiot')).toEqual(['Sign in to open TinkerBit Cloud', '/iot']);
        keepIdea({wish: 'Turn on a light when it gets dark', name: 'Light'});
        expect(title('/login?next=%2Fbeginner')[0]).toBe('One step left: sign in to open your project');
        keepIdea({template: 'night-light', name: 'Night Light'});
        expect(title('/login?next=%2Fbeginner')).toEqual(['One step left: sign in to open your Night Light', '/beginner']);
        // A sign-in that failed comes back without the address, but still with the idea.
        expect(title('/login?error=denied')).toEqual(['One step left: sign in to open your Night Light', '/beginner']);
        expect(peekIdea()).toMatchObject({name: 'Night Light'});
        expect(title('/login?next=https%3A%2F%2Fevil.example')[1]).toBe('/choose');
    });
});

describe('An idea on its way from a phone to a computer', () => {
    test('travels in the link, behind the #', () => {
        const wish = 'beep when it’s 50% dark & cold';
        const link = ideaLink({wish});
        expect(link.split('#')[0]).toBe(`${ORIGIN}/`);
        at(link);
        expect(ideaFromLink()).toEqual({wish});
        at(ideaLink({template: 'smart-dustbin'}));
        expect(ideaFromLink()).toEqual({template: 'smart-dustbin'});
        ['/', '/#notify', '/#idea=', '/#idea=%E0%A4%A'].forEach(address => {
            at(address);
            expect(ideaFromLink()).toBe(null);
        });
        expect(ideaLink(takeIdea())).toBe(`${ORIGIN}/beginner`);
    });

    const press = async () => {
        act(() => {
            ReactDOM.render(<SendLink title="Night Light" url="https://example.test/#project=night-light" />, root);
        });
        await act(async () => {
            root.querySelector('button').dispatchEvent(new window.MouseEvent('click', {bubbles: true}));
        });
        const status = root.querySelector('[role="status"]');
        return status && status.textContent;
    };
    const have = (name, value) => Object.defineProperty(navigator, name, {configurable: true, value});

    test('goes through the phone’s own menu, is copied, or is shown', async () => {
        have('share', jest.fn(() => Promise.resolve()));
        expect(await press()).toBe(null);
        expect(navigator.share).toHaveBeenCalledWith({title: 'Night Light', url: 'https://example.test/#project=night-light'});
        have('share', () => Promise.reject(Object.assign(new Error('closed'), {name: 'AbortError'})));
        expect(await press()).toBe(null);
        delete navigator.share;
        have('clipboard', {writeText: jest.fn(() => Promise.resolve())});
        expect(await press()).toMatch(/The link is copied/);
        have('clipboard', {writeText: () => Promise.reject(new Error('no'))});
        expect(await press()).toBe('https://example.test/#project=night-light');
    });
});
