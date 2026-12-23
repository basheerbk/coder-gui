import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import BoardDialog from '../../../src/beginner-studio/components/layout/BoardDialog.jsx';
import UploadButton from '../../../src/beginner-studio/components/layout/UploadButton.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider, useUpload} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {DEFAULT_BOARD, boardById, boardByUsb, setActiveBoard} from '../../../src/beginner-studio/domain/boards';

let mockBoard;
jest.mock('../../../src/beginner-studio/hooks/useBoardUpload.js', () => () => mockBoard);

const MAKER = boardById('maker-esp32');
const S3 = boardById('tinkerbit-s3');

let root;
let studio;
let upload;

const Probe = () => {
    studio = useStudio();
    upload = useUpload();
    return null;
};

const render = state => {
    mockBoard = Object.assign({
        phase: 'idle',
        message: '',
        log: '',
        progress: null,
        connected: true,
        supported: true,
        busy: false,
        pluggedIn: null,
        update: {phase: 'idle', message: '', progress: null},
        startOutput: ''
    }, state);
    act(() => {
        ReactDOM.render((
            <StudioProvider user={null}>
                <UploadProvider>
                    <Probe />
                    <UploadButton />
                    <BoardDialog />
                </UploadProvider>
            </StudioProvider>
        ), root);
    });
};
const button = label => [...document.querySelectorAll('button')].find(b => b.textContent === label);
const click = el => act(() => {
    el.dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const note = () => {
    const el = document.querySelector('[role="status"], [role="alert"]');
    return el ? el.textContent : '';
};
const SWITCH = 'Switch to TinkerBit ESP32-S3';

beforeEach(() => {
    const data = {};
    Object.defineProperty(window, 'localStorage', {
        value: {
            getItem: k => data[k] || null,
            setItem: (k, v) => {
                data[k] = String(v);
            },
            removeItem: k => {
                delete data[k];
            }
        },
        configurable: true,
        writable: true
    });
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    root.remove();
    setActiveBoard(DEFAULT_BOARD.id);
});

describe('a board that the project is not for', () => {
    test('a USB port tells the boards apart before they answer', () => {
        expect(boardByUsb(0x303A)).toBe(S3);
        [0x1A86, 0x10C4, 0x0403].forEach(vendorId => expect(boardByUsb(vendorId)).toBe(MAKER));
        // Not on USB: a Bluetooth port or the computer's own serial port.
        expect(boardByUsb()).toBeNull();
    });

    test('says so as soon as it is plugged in, and one press changes an empty project', () => {
        render({connected: false});
        expect(upload.wrongBoard).toBeNull();
        render({pluggedIn: MAKER});
        expect(upload.wrongBoard).toBeNull();
        expect(note()).toBe('');
        render({pluggedIn: S3});
        expect(note()).toMatch(/looks like a TinkerBit ESP32-S3, but your project is for the Maker ESP32\./);
        click(button(SWITCH));
        expect(studio.board).toBe(S3.id);
        expect(upload.wrongBoard).toBeNull();
        expect(note()).toBe('');
    });

    test('with parts plugged in it asks first', () => {
        render({pluggedIn: S3});
        act(() => studio.loadTemplate('door-alarm'));
        act(() => studio.selectModule('servo'));
        act(() => studio.connectToPort('D13'));
        expect(studio.connections.length).toBeGreaterThan(0);
        click(button(SWITCH));
        expect(studio.board).toBe(MAKER.id);
        expect(document.querySelector('[role="dialog"]').textContent).toMatch(/Switch to the TinkerBit ESP32-S3\?/);
        click(button('Switch board'));
        expect(studio.board).toBe(S3.id);
    });

    test('a note that was closed stays away until the board is plugged in again', () => {
        render({pluggedIn: S3});
        click(document.querySelector('button[aria-label="Close"]'));
        expect(note()).toBe('');
        render({pluggedIn: S3, phase: 'success'});
        expect(note()).toBe('');
        render({pluggedIn: S3, connected: false});
        expect(note()).toBe('');
        render({pluggedIn: S3});
        expect(note()).toMatch(/looks like/);
    });

    test('it is quiet while the board is busy', () => {
        render({pluggedIn: S3, busy: true, phase: 'uploading', message: 'Checking your board…', progress: 1});
        expect(button(SWITCH)).toBeUndefined();
    });

    test('after an upload that was refused, the error has the same button', () => {
        render({pluggedIn: S3});
        render({
            pluggedIn: S3,
            phase: 'error',
            message: 'This project is for the Maker ESP32, but a TinkerBit ESP32-S3 is plugged in.'
        });
        expect(document.querySelectorAll('[role="status"]')).toHaveLength(0);
        expect(document.querySelector('[role="alert"]').textContent).toMatch(
            /project is for the Maker ESP32, but a TinkerBit ESP32-S3 is plugged in\.Plug in the right board, or/);
        click(button(SWITCH));
        expect(studio.board).toBe(S3.id);
        expect(document.querySelector('[role="alert"]')).toBeNull();
        expect(button('Try again')).toBeTruthy();
    });

    test('other errors have no such button', () => {
        render({pluggedIn: MAKER, phase: 'error', message: 'Timed out waiting for the board'});
        expect(document.querySelector('[role="alert"]')).toBeTruthy();
        expect(button(SWITCH)).toBeUndefined();
    });
});
