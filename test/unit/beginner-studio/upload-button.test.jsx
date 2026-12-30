import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import TopBar from '../../../src/beginner-studio/components/layout/TopBar.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import useBoardUpload from '../../../src/beginner-studio/hooks/useBoardUpload.js';
import {HOLD_BOOT} from '../../../src/beginner-studio/micropython/holdBoot';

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
const SEND = 'Put it on my board';
const note = () => host.querySelector('[data-done]');
const plug = () => host.querySelector('[data-plug]');
const rows = () => [...plug().querySelectorAll('li')].map(li => li.textContent);
const sendIt = () => {
    press(SEND);
    if (plug()) {
        press('All plugged in');
    }
};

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
        update: {phase: 'idle', message: '', progress: null},
        prepare: jest.fn(),
        connectBoard: jest.fn(),
        updateBoard: jest.fn(() => Promise.resolve(null)),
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
    test('says what to plug in, sends the program and says what happens now', () => {
        press(SEND);
        expect(rows()).toEqual(['ButtonD1', 'LEDD2', 'USB cableComputer']);
        expect(plug().textContent).toContain('choose the one that starts with USB JTAG');
        expect(board.prepare).toHaveBeenCalledTimes(1);
        expect(board.uploadPython).not.toHaveBeenCalled();
        press('All plugged in');
        expect(plug()).toBe(null);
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

    test('asks to plug in only when the cables changed', () => {
        draw({connected: true});
        press(SEND);
        expect(rows()).toEqual(['ButtonD1', 'LEDD2']);
        expect(plug().textContent).not.toContain('USB JTAG');
        // A click elsewhere is not a yes.
        act(() => {
            document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
        });
        expect(plug()).toBe(null);
        expect(board.uploadPython).not.toHaveBeenCalled();
        sendIt();
        upload();
        act(() => studio.addBlock('wait', {params: {seconds: 1}}));
        press(SEND);
        expect(plug()).toBe(null);
        expect(board.uploadPython).toHaveBeenCalledTimes(2);
        upload();
        // The same cables, but the board was taken away: it is chosen again without more questions.
        draw({connected: false});
        press(SEND);
        expect(plug()).toBe(null);
        expect(board.uploadPython).toHaveBeenCalledTimes(3);
    });

    test('nothing to plug in, nothing to ask', () => {
        window.confirm = () => true;
        act(() => studio.newProject());
        draw({connected: true});
        press(SEND);
        expect(plug()).toBe(null);
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
    });

    test('gets a new board ready and then sends the program by itself', async () => {
        draw({connected: true, phase: 'error', message: 'This board does not have MicroPython. Choose Update board in the menu at the top right.'});
        const alert = () => host.querySelector('[role="alert"]');
        expect(alert().textContent).toMatch(/new to Studio.*erases what is on the board now/);
        let finish;
        board.updateBoard = jest.fn(() => new Promise(resolve => {
            finish = resolve;
        }));
        draw();
        press('Get my board ready (1 minute)');
        draw({busy: true, update: {phase: 'installing', message: 'MicroPython: writing', progress: 45}});
        expect(alert()).toBe(null);
        expect(button('Getting ready… 45%').disabled).toBe(true);
        // What the student changes in this minute goes along.
        act(() => studio.addBlock('wait', {params: {seconds: 7}}));
        draw({busy: false, update: {phase: 'done', message: '', progress: 100}});
        await act(async () => finish({lang: 'micropython'}));
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
        expect(board.uploadPython.mock.calls[0][0]).toBe(studio.generatedCode);
        expect(studio.generatedCode).toContain('7000');
    });

    test('while a new board needs BOOT and RESET, it shows the three steps', async () => {
        draw({connected: true, busy: true, update: {phase: 'installing', message: 'MicroPython: Bootloader: auto-reset…', progress: 5}});
        expect(host.querySelector('[data-boot]')).toBe(null);
        draw({update: {phase: 'installing', message: `MicroPython: ${HOLD_BOOT}`, progress: 5}});
        expect([...host.querySelectorAll('[data-boot] li')].map(li => li.textContent))
            .toEqual(['Hold BOOT on the board', 'Press RESET once', 'Let go of BOOT']);
        // The board leaves USB and comes back: it goes on.
        draw({connected: false, update: {phase: 'installing', message: 'MicroPython: Writing image 1/3…', progress: 20}});
        expect(host.querySelector('[data-boot]')).toBe(null);
    });

    test('a board in its flashing mode can be got ready with the gold button too', async () => {
        draw({connected: true, phase: 'error', message: 'The board is waiting for new firmware, so it cannot run a program. Press RESET on the board once, without holding BOOT, then try again.'});
        await act(async () => press('Get my board ready (1 minute)'));
        expect(board.updateBoard).toHaveBeenCalledTimes(1);
    });

    test('a board that did not get ready says why and can be tried again', async () => {
        draw({connected: true, phase: 'error', message: 'This board has an older TinkerBit firmware.'});
        expect(host.querySelector('[role="alert"]').textContent).toMatch(/needs an update first/);
        await act(async () => press('Get my board ready (1 minute)'));
        draw({update: {phase: 'error', message: 'Timed out waiting for download mode', progress: null}});
        expect(host.querySelector('[role="alert"]').textContent).toMatch(/Hold BOOT on the board.*Then try again/);
        await act(async () => press('Try again'));
        expect(board.updateBoard).toHaveBeenCalledTimes(2);
        expect(board.uploadPython).not.toHaveBeenCalled();
    });

    test('an error of Update board in the menu does not show here', () => {
        draw({connected: true, update: {phase: 'error', message: 'Timed out', progress: null}});
        expect(host.querySelector('[role="alert"]')).toBe(null);
        expect(button(SEND)).toBeTruthy();
    });

    test('says it once for each way of plugging in, and a click elsewhere closes it', () => {
        draw({connected: true});
        sendIt();
        upload();
        expect(note()).toBeTruthy();
        act(() => {
            document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}));
        });
        expect(note()).toBe(null);
        // The same parts with a changed program: no need to say it again.
        act(() => studio.addBlock('wait', {params: {seconds: 1}}));
        sendIt();
        upload();
        expect(note()).toBe(null);
        // Nothing can be saved in this test browser, so Studio asks before it opens another project.
        window.confirm = () => true;
        act(() => studio.loadTemplate('night-light'));
        sendIt();
        upload();
        expect(note().textContent).toContain('Light sensor');
        // It is about the program on the screen.
        act(() => studio.clearProgram());
        expect(note()).toBe(null);
    });

    test('there are two steps, and the start page has none', () => {
        const steps = () => [...host.querySelectorAll('nav button')].map(b => b.textContent);
        expect(steps()).toEqual(['1Build', '2Code']);
        act(() => studio.setView('code'));
        expect(steps()).toEqual(['1Build', '2Code']);
        act(() => studio.setView('start'));
        expect(steps()).toEqual([]);
    });

    test('an upload stays in sight on the start page', () => {
        const bar = () => host.querySelector('header').textContent;
        draw({connected: true});
        act(() => studio.setView('start'));
        expect(bar()).not.toContain(SEND);
        draw({phase: 'uploading', busy: true, progress: 30});
        expect(bar()).toContain('Sending… 30%');
        expect(bar()).toContain('Cancel');
    });

    test('says what went wrong and offers to try again', () => {
        const alert = () => host.querySelector('[role="alert"]').textContent;
        draw({phase: 'error', message: 'No port selected by the user.'});
        expect(alert()).toContain('It starts with USB JTAG.');
        expect(alert()).toContain('Plug it in with the USB cable');
        draw({connected: true, message: 'The device has been lost.'});
        expect(alert().length).toBeGreaterThan(10);
        press('Try again');
        press('All plugged in');
        expect(board.uploadPython).toHaveBeenCalledTimes(1);
    });

    test('a browser that cannot reach the board points to Chrome and to the project file', () => {
        draw({supported: false, phase: 'error', message: 'Use Chrome or Edge on a computer for Upload.'});
        expect(host.querySelector('[role="alert"]').textContent).toMatch(/Chrome or Edge.*save it to a file/);
    });
});
