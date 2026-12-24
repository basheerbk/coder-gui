import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import GuideLine from '../../../src/beginner-studio/components/layout/GuideLine.jsx';
import TopBar from '../../../src/beginner-studio/components/layout/TopBar.jsx';
import RunView from '../../../src/beginner-studio/components/run/RunView.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import useBoardUpload from '../../../src/beginner-studio/hooks/useBoardUpload.js';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));
jest.mock('../../../src/beginner-studio/hooks/useBoardUpload.js', () => ({default: jest.fn(), __esModule: true}));
jest.mock('../../../src/beginner-studio/components/code/SerialMonitorPanel.jsx', () => ({default: () => null, __esModule: true}));
jest.mock('../../../src/beginner-studio/components/layout/AccountMenu.jsx', () => ({default: () => null, __esModule: true}));

let host;
let studio;
let board;
const Watch = () => {
    studio = useStudio();
    return null;
};
const draw = change => {
    board = Object.assign({}, board, change);
    useBoardUpload.mockImplementation(() => board);
    act(() => {
        ReactDOM.render(
            <StudioProvider user={null}>
                <UploadProvider><Watch /><TopBar /><GuideLine /><RunView /></UploadProvider>
            </StudioProvider>, host);
    });
};
const button = label => [...host.querySelectorAll('main button')].find(b => b.textContent === label);
const press = label => act(() => {
    button(label).dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const now = () => host.querySelector('main [aria-current="step"] h2').textContent;
const guide = () => host.querySelector('[data-guide]').textContent;
const ticks = () => [...host.querySelectorAll('nav button')].filter(b => b.textContent.indexOf('✓') === 0).map(b => b.textContent.slice(1));

beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    board = {
        supported: true,
        connected: false,
        phase: 'idle',
        busy: false,
        progress: 0,
        message: '',
        log: '',
        connectBoard: jest.fn(),
        uploadPython: jest.fn(),
        cancelUpload: jest.fn(),
        startOutput: jest.fn()
    };
    draw();
    act(() => studio.loadTemplate('button-lamp'));
    act(() => studio.setView('run'));
});
afterEach(() => {
    ReactDOM.unmountComponentAtNode(host);
    document.body.removeChild(host);
});

describe('the Run page', () => {
    test('goes from connecting to trying it out, one step at a time', () => {
        expect(now()).toBe('Connect your board');
        press('Connect');
        expect(board.connectBoard).toHaveBeenCalledTimes(1);

        draw({connected: true});
        expect(now()).toBe('Send your program');
        expect(guide()).toContain('Your board is ready.');
        press('Send it');
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
        expect(board.uploadPython.mock.calls[0][0]).toBe(studio.generatedCode);

        draw({phase: 'uploading', busy: true, progress: 40});
        expect(host.querySelector('main [role="progressbar"]').getAttribute('aria-valuenow')).toBe('40');
        expect(button('Send it')).toBeUndefined();

        draw({phase: 'success', busy: false, progress: 100});
        expect(now()).toBe('Try it out');
        expect(guide()).toContain('It is on your board!');
        expect(host.textContent).toContain('When the Button is pressed, the LED turns on for 0.3 seconds.');
        expect(host.textContent).toContain('Is the Button plugged into D1, until it clicks?');
        expect(ticks()).toEqual(['Build', 'Code']);
        act(() => studio.setView('code'));
        expect(ticks()).toEqual(['Build', 'Run']);
        act(() => studio.setView('run'));

        // The board goes back to rest, and the program is still the one on the screen.
        draw({phase: 'idle'});
        expect(now()).toBe('Try it out');
        // A change is not on the board yet; taking it back is.
        act(() => studio.clearProgram());
        expect(button('Go to Code')).toBeTruthy();
        act(() => studio.undo());
        expect(now()).toBe('Try it out');
        act(() => studio.addBlock('wait', {params: {seconds: 1}}));
        expect(now()).toBe('Send your program');
        expect(button('Send it')).toBeTruthy();
    });

    const alertIn = n => Boolean(host.querySelectorAll('main ol > li')[n].querySelector('[role="alert"]'));

    test('an error is shown at the step it belongs to', () => {
        draw({phase: 'error', message: 'No port selected by the user.'});
        expect([alertIn(0), alertIn(1)]).toEqual([true, false]);
        draw({connected: true, message: 'The board stopped answering.'});
        expect([alertIn(0), alertIn(1)]).toEqual([false, true]);
    });

    test('a browser that cannot reach the board says so before anyone tries', () => {
        draw({supported: false});
        expect(guide()).toContain('Open Studio in Chrome or Edge.');
        expect(host.querySelector('main').textContent).toContain('This browser cannot talk to your board.');
        expect(button('Connect')).toBeUndefined();
    });

    test('a board that is picked anew may hold another program', () => {
        draw({connected: true});
        press('Send it');
        draw({phase: 'uploading', busy: true});
        draw({phase: 'success', busy: false});
        expect(now()).toBe('Try it out');
        // Unplugged: the program stays on the board. Another one picked: nobody knows.
        draw({connected: false, phase: 'idle'});
        expect(now()).toBe('Try it out');
        press('Connect');
        draw({connected: true});
        expect(now()).toBe('Send your program');
    });

    test('an upload stays in sight on the start page', () => {
        const bar = () => host.querySelector('header').textContent;
        draw({connected: true});
        act(() => studio.setView('start'));
        expect(bar()).not.toMatch(/Upload/);
        draw({phase: 'uploading', busy: true, progress: 30});
        expect(bar()).toContain('Uploading… 30%');
        expect(bar()).toContain('Cancel');
    });

    test('says what went wrong and offers to try again', () => {
        draw({connected: true, phase: 'error', message: 'The device has been lost.'});
        expect(host.querySelector('main [role="alert"]').textContent.length).toBeGreaterThan(10);
        press('Try again');
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
        expect(now()).toBe('Send your program');
    });
});
