// Loaded fresh for every test, together with the modules that remember the visitor's choice.
let React;
let ReactDOM;
let act;
let mockInit;
jest.mock('@microsoft/clarity', () => ({
    __esModule: true,
    default: {init: (...args) => mockInit(...args), setTag: () => {}, event: () => {}, identify: () => {}}
}));

let root;
let store;
let clarity;
let choice;
let Question;

const open = () => {
    act(() => {
        ReactDOM.render(<Question />, root);
    });
};
const button = text => Array.from(root.querySelectorAll('button')).find(el => el.textContent.includes(text));
const click = text => act(() => {
    button(text).dispatchEvent(new window.MouseEvent('click', {bubbles: true}));
});

beforeEach(() => {
    jest.resetModules();
    mockInit = jest.fn();
    process.env.CLARITY_ID = 'test-id';
    store = {};
    Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: {getItem: key => (key in store ? store[key] : null), setItem: (key, value) => {
            store[key] = value;
        }}
    });
    React = require('react');
    ReactDOM = require('react-dom');
    act = require('react-dom/test-utils').act;
    clarity = require('../../../src/lib/clarity');
    choice = require('../../../src/lib/tracking-choice');
    Question = require('../../../src/site/TrackingChoice.jsx').default;
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    root.remove();
    delete process.env.CLARITY_ID;
    delete window.localStorage;
});

describe('Tracking', () => {
    test('nothing starts before the visitor says yes', () => {
        clarity.initialClarity('landing');
        open();
        expect(mockInit).not.toHaveBeenCalled();
        click('Yes');
        expect(mockInit).toHaveBeenCalledTimes(1);
        expect(button('Yes')).toBe(undefined);
        expect(choice.readTrackingChoice()).toBe('yes');
    });

    test('a no is remembered, and the question does not come back', () => {
        clarity.initialClarity('landing');
        open();
        click('No, thanks');
        expect(mockInit).not.toHaveBeenCalled();
        ReactDOM.unmountComponentAtNode(root);
        open();
        expect(root.innerHTML).toBe('');
        clarity.initialClarity('beginner');
        expect(mockInit).not.toHaveBeenCalled();
    });

    test('a yes counts on the next page too', () => {
        store['tb-tracking-choice'] = 'yes';
        clarity.initialClarity('beginner');
        expect(mockInit).toHaveBeenCalledTimes(1);
    });

    test('a browser without storage is asked, and tracked only after a yes', () => {
        Object.defineProperty(window, 'localStorage', {configurable: true, get: () => {
            throw new Error('blocked');
        }});
        clarity.initialClarity('landing');
        open();
        expect(mockInit).not.toHaveBeenCalled();
        click('Yes');
        expect(mockInit).toHaveBeenCalledTimes(1);
    });
});
