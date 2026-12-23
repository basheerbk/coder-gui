import fs from 'fs';
import path from 'path';

import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {BOARD_ART} from '../../../src/beginner-studio/assets/hub';
import {connectionBox} from '../../../src/beginner-studio/components/build/ModuleArt.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {loadProject, saveProject} from '../../../src/beginner-studio/domain/autosave';
import {
    BOARDS,
    DEFAULT_BOARD,
    activeBoard,
    boardById,
    canOpenBoard,
    setActiveBoard
} from '../../../src/beginner-studio/domain/boards';
import {boardLeds, boardScene, boardTraces} from '../../../src/beginner-studio/domain/boardLayout';
import {cloudAddProblem} from '../../../src/beginner-studio/domain/cloud';
import {MODULES, moduleById} from '../../../src/beginner-studio/domain/modules';
import {canRepeat} from '../../../src/beginner-studio/domain/partCopies';
import {
    boardOutline,
    boardPorts,
    compatibilityHint,
    fitsWithCloud,
    isPortCompatible,
    pickPortForModule,
    portById,
    portPosition
} from '../../../src/beginner-studio/domain/ports';
import {generatePython, micropythonGaps} from '../../../src/beginner-studio/domain/pycodegen';
import {
    TEMPLATES,
    quickStartTemplates,
    templateById,
    templatesFor
} from '../../../src/beginner-studio/domain/templates';
import {WrongChipError, boardOf, readBoardInfo} from '../../../src/beginner-studio/micropython/boardInfo';

jest.mock('../../../src/lib/web-serial/esptool-flash', () => ({flashEspImagesOnPort: jest.fn()}));
const {firmwareImages} = require('../../../src/beginner-studio/micropython/installFirmware');

const MAKER = boardById('maker-esp32');
const S3 = boardById('tinkerbit-s3');

/** Each board's own list of jacks and pins, which the library on the board uses. */
const BOARD_PY = {
    'maker-esp32': 'lib/tinkerbit/board.py',
    'tinkerbit-s3': 'firmware/boards/TINKERBIT_S3/tinkerbit/board.py'
};

/** Kept for Studio's own use: the NET light will show Cloud's state. */
const NOT_IN_STUDIO = {
    'maker-esp32': [],
    'tinkerbit-s3': ['NET']
};

const libraryName = port => port.library || port.label;

const libraryBoard = id => {
    const text = fs.readFileSync(path.join(__dirname, '../../../firmware/micropython', BOARD_PY[id]), 'utf8');
    const jacks = {};
    text.split(/\r?\n/).forEach(line => {
        const jack = /^ {4}"(\w+)": \{"kind": "\w+", "pins": (\{[^}]*\})/.exec(line);
        if (jack) {
            jacks[jack[1]] = JSON.parse(jack[2]);
        }
    });
    return {id: /^ID = "([^"]+)"$/m.exec(text)[1], jacks};
};

const memoryStorage = () => {
    const data = {};
    return {
        data,
        getItem: k => {
            const value = data[k];
            return typeof value === 'string' ? value : null;
        },
        setItem: (k, v) => {
            data[k] = String(v);
        },
        removeItem: k => {
            delete data[k];
        }
    };
};

let store;
beforeEach(() => {
    store = memoryStorage();
    Object.defineProperty(window, 'localStorage', {value: store, configurable: true, writable: true});
});

afterEach(() => setActiveBoard(DEFAULT_BOARD.id));

const fits = (part, board, cloudOn) => board.ports
    .filter(port => isPortCompatible(port, moduleById(part), {}, cloudOn, board))
    .map(port => port.label);

describe('every board', () => {
    BOARDS.forEach(board => {
        test(`${board.name}: jacks and pins are the ones the library on the board uses`, () => {
            const library = libraryBoard(board.id);
            expect(library.id).toBe(board.id);
            const names = board.ports.map(libraryName);
            expect(names.concat(NOT_IN_STUDIO[board.id]).sort()).toEqual(Object.keys(library.jacks).sort());
            board.ports.filter(port => port.pins.length).forEach(port => {
                const pins = library.jacks[libraryName(port)];
                const named = Object.assign({}, port.ultra, port.uart, port.spi, port.motors && {
                    a1: port.motors.A.in1,
                    a2: port.motors.A.in2,
                    b1: port.motors.B.in1,
                    b2: port.motors.B.in2
                });
                Object.keys(named).forEach(role => {
                    expect([port.id, role, Number(named[role])]).toEqual([port.id, role, pins[role]]);
                });
                const gpios = Object.keys(pins).map(role => pins[role]);
                port.pins.forEach(pin => expect(gpios).toContain(Number(pin)));
                expect(port.pins).toContain(port.pin);
                if (pins.sig) {
                    expect(Number(port.pin)).toBe(pins.sig);
                }
            });
        });

        test(`${board.name}: every part has a jack, and the first choice is one that fits`, () => {
            expect(board.parts.filter(id => !moduleById(id))).toEqual([]);
            const lost = board.parts.filter(id =>
                !isPortCompatible(portById(pickPortForModule(moduleById(id), {}, false, board), board),
                    moduleById(id), {}, false, board));
            expect(lost).toEqual([]);
            Object.keys(board.prefer).forEach(key => board.prefer[key].forEach(id => {
                expect(portById(id, board)).toBeTruthy();
            }));
        });

        test(`${board.name}: a wrong jack always says something useful`, () => {
            board.ports.forEach(port => {
                expect(compatibilityHint(port, null, false, board)).toBe(port.about);
                MODULES.forEach(mod => [false, true].forEach(cloudOn => {
                    const hint = compatibilityHint(port, mod, cloudOn, board);
                    expect(hint).toMatch(/^[A-Z0-9].{10,}/);
                    expect(hint).not.toMatch(/undefined|null/);
                }));
            });
        });

        test(`${board.name}: the drawing has every jack and every part of the board, at its own place`, () => {
            setActiveBoard(board.id);
            const outline = boardOutline();
            const scene = boardScene();
            const [x, y, w, h] = BOARD_ART[board.id].box;
            expect([x, y]).toEqual([0, 0]);
            expect(w).toBeCloseTo(outline.w, 0);
            // The artwork may be a little longer than the board: the USB socket sticks out.
            expect(h).toBeGreaterThanOrEqual(outline.h);
            const centres = boardPorts().map(port => {
                const {footprint: fp, cardX, cardY} = portPosition(port);
                const at = {x: fp.x + (fp.w / 2), y: fp.y + (fp.d / 2)};
                expect(at.x > 0 && at.x < outline.w && at.y > 0 && at.y < outline.h).toBe(true);
                [cardX, cardY].forEach(n => expect(Number.isFinite(n)).toBe(true));
                if (port.kind === 'onboard') {
                    const card = connectionBox({moduleId: 'led', portId: port.id});
                    expect(card.y).toBeGreaterThan(outline.y + outline.h);
                    expect(card.x).toBeGreaterThanOrEqual(scene.x);
                    expect(card.x + card.w).toBeLessThanOrEqual(scene.x + scene.w);
                    expect(card.y + card.h).toBeLessThanOrEqual(scene.y + scene.h);
                }
                return `${Math.round(at.x)},${Math.round(at.y)}`;
            });
            expect(new Set(centres).size).toBe(centres.length);
            // Each jack with a wire on the board has copper, one line per wire (GND and VCC are not drawn).
            const traces = boardTraces();
            boardPorts().filter(port => port.hub)
                .forEach(port => expect([port.id, traces.filter(t => t.id === port.id).length]).toEqual([port.id, 1]));
            boardLeds().filter(led => led.mode === 'part')
                .forEach(led => expect(portById(led.port)).toBeTruthy());
        });
    });
});

describe('the Maker ESP32', () => {
    test('is what projects use unless they say otherwise, and runs every part', () => {
        expect(DEFAULT_BOARD).toBe(MAKER);
        expect(activeBoard()).toBe(MAKER);
        expect(MAKER.parts).toEqual(MODULES.map(m => m.id));
        expect(fits('led', MAKER).sort()).toEqual(['A1', 'A2', 'A3', 'A4', 'D13']);
        expect(templatesFor(MAKER)).toBe(TEMPLATES);
    });
});

describe('the TinkerBit ESP32-S3', () => {
    test('on/off parts share D1–D3 with the distance sensor; voltage sensors go into A1 and A2', () => {
        ['servo', 'buzzer', 'relay', 'dht', 'ir', 'ldr', 'flame', 'ultra'].forEach(id => {
            expect([id, fits(id, S3)]).toEqual([id, ['D1', 'D2', 'D3']]);
        });
        ['soil', 'mq2'].forEach(id => expect([id, fits(id, S3)]).toEqual([id, ['A1', 'A2']]));
        expect(fits('l293d', S3)).toEqual(['MD']);
        expect(compatibilityHint(portById('A1', S3), moduleById('servo'), false, S3))
            .toBe('The Servo Motor goes into D1, D2 or D3');
    });

    test('I2C parts use both jacks, then share the first', () => {
        const oled = moduleById('oled');
        expect(pickPortForModule(oled, {}, false, S3)).toBe('I2C1');
        expect(pickPortForModule(oled, {I2C1: true}, false, S3)).toBe('I2C2');
        expect(pickPortForModule(oled, {I2C1: true, I2C2: true}, false, S3)).toBe('I2C1');
    });

    test('parts it has no jack for are refused, with the reason', () => {
        ['stepper', 'rfid', 'hc05', 'relay4'].forEach(id => {
            expect(fits(id, S3)).toEqual([]);
            expect(pickPortForModule(moduleById(id), {}, false, S3)).toBeFalsy();
        });
        expect(compatibilityHint(portById('D1', S3), moduleById('hc05'), false, S3))
            .toBe('HC-05 Bluetooth does not work with this board');
    });

    test('the LED is its USR light and the button its BOOT button: one of each, and no jack takes them', () => {
        const [led, btn] = ['led', 'btn'].map(moduleById);
        [false, true].forEach(cloudOn => {
            expect(fits('led', S3, cloudOn)).toEqual(['USR']);
            expect(fits('btn', S3, cloudOn)).toEqual(['BOOT']);
        });
        expect(pickPortForModule(led, {}, false, S3)).toBe('USR');
        expect(compatibilityHint(portById('D1', S3), btn, false, S3))
            .toBe('Push Button is built into the board, so it needs no cable');
        expect(compatibilityHint(portById('BTN', S3), null, false, S3)).toBe('BOOT: the button on the board');
        // Neither can Bluetooth go on the light, or a second light anywhere.
        expect(fits('ble', S3)).toEqual(['ESP']);
        expect(canRepeat(led)).toBe(true);
        setActiveBoard(S3.id);
        expect(canRepeat(led)).toBe(false);
    });

    test('takes a distance sensor in each D jack; the Maker ESP32 has one jack for it', () => {
        const ultra = moduleById('ultra');
        expect(fits('ultra', MAKER)).toEqual(['D5']);
        expect(canRepeat(ultra)).toBe(false);
        setActiveBoard(S3.id);
        expect(fits('ultra', S3)).toEqual(['D1', 'D2', 'D3']);
        expect(canRepeat(ultra)).toBe(true);
        expect(['oled', 'l293d', 'ble'].filter(id => canRepeat(moduleById(id)))).toEqual([]);
    });

    test('A1 and A2 keep working while Cloud is on, unlike the Maker ESP32\'s A jacks', () => {
        const soilOnA1 = [{id: 'c1', moduleId: 'soil', portId: 'A1', pin: '1'}];
        const soil = moduleById('soil');
        expect(cloudAddProblem(soilOnA1)).toMatch(/A1–A4 switch off/);
        expect(fitsWithCloud(soil, MAKER)).toBe(false);
        setActiveBoard(S3.id);
        expect(cloudAddProblem(soilOnA1)).toBeNull();
        expect(fitsWithCloud(soil)).toBe(true);
        expect(fits('soil', S3, true)).toEqual(['A1', 'A2']);
    });

    test('built-in projects use its parts and jacks, and its programs miss nothing', () => {
        const list = templatesFor(S3);
        expect(list.length).toBeGreaterThan(45);
        list.forEach(t => {
            t.connections.forEach(c => {
                expect(S3.parts).toContain(c.moduleId);
                expect(isPortCompatible(portById(c.portId, S3), moduleById(c.moduleId), {}, t.cloud, S3)).toBe(true);
            });
            expect([t.id, micropythonGaps(t.connections, t.program)]).toEqual([t.id, []]);
        });
        expect(list.some(t => t.id === 'rfid-door')).toBe(false);
        setActiveBoard(S3.id);
        expect(templateById('rfid-door')).toBeNull();
        // The first projects need nothing but the board.
        expect(quickStartTemplates().slice(0, 2)
            .map(t => [t.id, t.connections.map(c => [c.portId, c.pin])])).toEqual([
            ['led-blink', [['USR', '47']]],
            ['button-lamp', [['BTN', '0'], ['USR', '47']]]
        ]);
        const lamp = templateById('button-lamp');
        const lampCode = generatePython(lamp.connections, lamp.program);
        expect(lampCode).toContain('btn = tinkerbit.Button("BTN")');
        expect(lampCode).toContain('led = tinkerbit.Led("USR")');
        const garden = templateById('smart-garden');
        const code = generatePython(garden.connections, garden.program);
        expect(code).toMatch(/^# Made with TinkerBit Beginner Studio for the TinkerBit ESP32-S3 RJ11 kit\./);
        expect(code).toContain('soil = tinkerbit.Soil("A1")');
        expect(code).toContain('relay = tinkerbit.Relay("D1")');
    });

    test('is told apart by its chip name', async () => {
        const link = machine => ({
            tryEnterRaw: () => Promise.resolve(true),
            run: () => Promise.resolve(`TB_INFO ${JSON.stringify({lang: 'micropython', machine})}\r\n`)
        });
        const s3 = 'TinkerBit ESP32-S3 with ESP32S3';
        const maker = 'Generic ESP32 module with ESP32';
        expect((await readBoardInfo(link(s3), {board: S3})).machine).toBe(s3);
        expect((await readBoardInfo(link(maker), {board: MAKER})).machine).toBe(maker);
        // Update board takes every board, so it asks for none.
        expect(boardOf(await readBoardInfo(link(s3)))).toBe(S3);
        expect(boardOf(await readBoardInfo(link(maker)))).toBe(MAKER);
        [null, {lang: 'arduino'}, {machine: 'ESP32C3 module with ESP32C3'}].forEach(info =>
            expect(boardOf(info)).toBeNull());
        const refusal = (machine, board) => readBoardInfo(link(machine), {board}).then(() => null, err => err);
        const s3OnMaker = await refusal(s3, MAKER);
        expect(s3OnMaker).toBeInstanceOf(WrongChipError);
        expect(s3OnMaker.message)
            .toBe('This project is for the Maker ESP32, but a TinkerBit ESP32-S3 is plugged in.');
        expect(s3OnMaker.board).toBe(S3);
        expect((await refusal(maker, S3)).message)
            .toBe('This project is for the TinkerBit ESP32-S3, but a Maker ESP32 is plugged in.');
    });

    test('takes firmware made for its chip, from address 0', () => {
        const image = (chipId, address) => {
            const bin = new Uint8Array((0x10000 - address) + 64);
            [0, 0x10000 - address].forEach(at => {
                bin[at] = 0xE9;
                bin[at + 12] = chipId;
            });
            bin[0x8000 - address] = 0xAA;
            bin[0x8001 - address] = 0x50;
            return bin;
        };
        expect(firmwareImages(image(9, 0), S3).map(i => i.address)).toEqual([0, 0xe000, 0x10000]);
        expect(firmwareImages(image(0, 0x1000), MAKER).map(i => i.address)).toEqual([0x1000, 0xe000, 0x10000]);
        expect(() => firmwareImages(image(9, 0), MAKER)).toThrow('different chip (for example ESP32-S3)');
        expect(() => firmwareImages(image(0, 0x1000), S3)).toThrow('different chip (for example ESP32)');
    });
});

describe('a saved project and its board', () => {
    const KEY = 'tb_beginner_project:local';
    const project = {projectName: 'Lamp', connections: [], program: []};

    test('is saved with the project; projects from before that are for the Maker ESP32', () => {
        saveProject(null, Object.assign({board: MAKER.id}, project));
        expect(JSON.parse(store.data[KEY]).board).toBe('maker-esp32');
        expect(loadProject(null).board).toBe('maker-esp32');
        const old = JSON.parse(store.data[KEY]);
        delete old.board;
        store.data[KEY] = JSON.stringify(old);
        expect(loadProject(null)).toMatchObject({board: 'maker-esp32', projectName: 'Lamp'});
    });

    test('is not opened on the wrong board when Studio does not know its own', () => {
        expect(BOARDS.map(board => canOpenBoard(board.id))).toEqual([true, true]);
        saveProject(null, Object.assign({board: S3.id}, project));
        expect(loadProject(null).board).toBe(S3.id);
        ['some-later-board', null, 7].forEach(board => {
            saveProject(null, Object.assign({board}, project));
            expect(loadProject(null)).toBeNull();
        });
    });

    describe('in Studio', () => {
        let api;
        let root;
        const Probe = () => {
            api = useStudio();
            return null;
        };
        const open = saved => {
            store.data[KEY] = JSON.stringify(Object.assign({v: 1}, project, saved));
            root = document.createElement('div');
            act(() => {
                ReactDOM.render(<StudioProvider user={null}><Probe /></StudioProvider>, root);
            });
        };

        beforeEach(() => jest.useFakeTimers());
        afterEach(() => {
            act(() => {
                ReactDOM.unmountComponentAtNode(root);
            });
            jest.useRealTimers();
        });

        test('an old project opens on the Maker ESP32 and is saved with it', () => {
            open();
            expect(api.board).toBe('maker-esp32');
            act(() => api.setProjectName('Lamp 2'));
            act(() => {
                jest.runTimersToTime(600);
            });
            expect(JSON.parse(store.data[KEY])).toMatchObject({board: 'maker-esp32', projectName: 'Lamp 2'});
        });

        test('everything follows the project\'s board, and one without Arduino gets MicroPython', () => {
            store.data['tb.boardLanguage'] = 'arduino';
            open({board: S3.id});
            expect(activeBoard()).toBe(S3);
            expect(api.boardLanguage).toBe('micropython');
            act(() => api.selectModule('servo'));
            act(() => api.connectToPort('A1'));
            expect(api.wireHint).toBe('The Servo Motor goes into D1, D2 or D3');
            act(() => api.connectToPort('D2'));
            expect(api.connections).toMatchObject([{moduleId: 'servo', portId: 'D2', pin: '14'}]);
            expect(api.generatedCode).toContain('tinkerbit.Servo("D2")');
            act(() => api.selectModule('cloud'));
            expect(api.wireHint).toBe('Cloud added.');
            act(() => api.loadTemplate('smart-garden'));
            expect(api.board).toBe(S3.id);
            expect(api.connections.map(c => c.portId)).toEqual(['A1', 'D1']);
        });

        test('the S3\'s own light and button snap into place, also with Cloud on, with their first block', () => {
            open({board: S3.id});
            act(() => api.selectModule('led'));
            expect(api.wireHint).toBe('USR: the light on the board, no cable needed');
            expect(api.flashPortId).toBe('USR');
            act(() => api.selectModule('cloud'));
            act(() => api.selectModule('btn'));
            expect(api.wireHint).toBe('BOOT: the button on the board, no cable needed');
            expect(api.selectedModule).toBeNull();
            expect(api.connections.map(c => [c.moduleId, c.portId, c.pin]))
                .toEqual([['led', 'USR', '47'], ['cloud', 'ONBOARD', '-'], ['btn', 'BTN', '0']]);
            expect(api.program.map(b => b.type)).toEqual([moduleById('led').actions[0].type, 'if_then']);
            // Three cards below the board, none over another.
            const boxes = api.connections.map(c => connectionBox(c, c.offsetX, c.offsetY)).sort((a, b) => a.x - b.x);
            expect(boxes[0].x + boxes[0].w).toBeLessThanOrEqual(boxes[1].x);
            expect(boxes[1].x + boxes[1].w).toBeLessThanOrEqual(boxes[2].x);
            act(() => api.selectModule('led'));
            expect(api.wireHint).toBe('LED is already on the board');
            expect(api.connections.length).toBe(3);
            // A second LED cannot go into a jack.
            act(() => api.connectToPort('D1'));
            expect(api.connections.length).toBe(3);
        });
    });
});
