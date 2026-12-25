import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import TopBar from '../../../src/beginner-studio/components/layout/TopBar.jsx';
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
                <UploadProvider><Watch /><TopBar /></UploadProvider>
            </StudioProvider>, host);
    });
};
const button = label => [...host.querySelectorAll('header button')].find(b => b.textContent === label);
const press = label => act(() => {
    button(label).dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const note = () => host.querySelector('[data-done]');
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
});
afterEach(() => {
    ReactDOM.unmountComponentAtNode(host);
    document.body.removeChild(host);
});

const upload = () => {
    draw({phase: 'uploading', busy: true, progress: 40});
    draw({phase: 'success', busy: false, progress: 100});
    draw({phase: 'idle'});
};

describe('the gold button', () => {
    test('connects the board, sends the program and says what happens now', () => {
        press('Connect board');
        expect(board.connectBoard).toHaveBeenCalledTimes(1);
        draw({connected: true});
        press('Upload');
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
        expect(board.uploadPython.mock.calls[0][0]).toBe(studio.generatedCode);
        expect(note()).toBe(null);
        upload();
        expect(note().textContent).toContain('When the Button is pressed, the LED turns on for 0.3 seconds.');
        expect(note().textContent).toContain('Is the Button plugged into D1, until it clicks?');
        press('Board messages');
        expect([studio.view, studio.showSerial]).toEqual(['code', true]);
        expect(note()).toBe(null);
    });

    test('says it once for each way of plugging in, and a click elsewhere closes it', () => {
        draw({connected: true});
        press('Upload');
        upload();
        expect(note()).toBeTruthy();
        act(() => {
            document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
        });
        expect(note()).toBe(null);
        // The same parts with a changed program: no need to say it again.
        act(() => studio.addBlock('wait', {params: {seconds: 1}}));
        press('Upload');
        upload();
        expect(note()).toBe(null);
        // Nothing can be saved in this test browser, so Studio asks before it opens another project.
        window.confirm = () => true;
        act(() => studio.loadTemplate('night-light'));
        press('Upload');
        upload();
        expect(note().textContent).toContain('Light sensor');
        // It is about the program on the screen.
        act(() => studio.clearProgram());
        expect(note()).toBe(null);
    });

    test('there are two steps, and the start page has none', () => {
        expect(ticks()).toEqual(['Code']);
        act(() => studio.setView('code'));
        expect(ticks()).toEqual(['Build']);
        expect(host.querySelectorAll('nav button')).toHaveLength(2);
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
        const alert = () => host.querySelector('[role="alert"]').textContent;
        draw({phase: 'error', message: 'No port selected by the user.'});
        expect(alert()).toContain('Pick your board in the list that pops up.');
        expect(alert()).toContain('Plug it in with the USB cable');
        draw({connected: true, message: 'The device has been lost.'});
        expect(alert().length).toBeGreaterThan(10);
        press('Try again');
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
    });

    test('a browser that cannot reach the board points to Chrome and to the project file', () => {
        draw({supported: false, phase: 'error', message: 'Use Chrome or Edge on a computer for Upload.'});
        expect(host.querySelector('[role="alert"]').textContent).toMatch(/Chrome or Edge.*save it to a file/);
    });
});
