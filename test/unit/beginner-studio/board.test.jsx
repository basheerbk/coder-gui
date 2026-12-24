import fs from 'fs';
import path from 'path';

import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {BOARD_ART} from '../../../src/beginner-studio/assets/hub';
import {connectionBox, hasModuleArt} from '../../../src/beginner-studio/components/build/ModuleArt.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import board from '../../../src/beginner-studio/domain/board';
import {LEDS, SCENE, TRACES} from '../../../src/beginner-studio/domain/boardLayout';
import {MODULES, moduleById} from '../../../src/beginner-studio/domain/modules';
import {canRepeat} from '../../../src/beginner-studio/domain/partCopies';
import {
    BOARD,
    PORTS,
    compatibilityHint,
    isPortCompatible,
    neededKind,
    pickPortForModule,
    pickPorts,
    portById,
    portPosition,
    usualJack
} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {TEMPLATES, quickStartTemplates, templateById} from '../../../src/beginner-studio/domain/templates';

/** The board's jacks and pins as the library on the board has them. */
const libraryBoard = () => {
    const file = path.join(__dirname, '../../../firmware/micropython/lib/tinkerbit/board.py');
    const text = fs.readFileSync(file, 'utf8');
    const jacks = {};
    text.split(/\r?\n/).forEach(line => {
        const jack = /^ {4}"(\w+)": \{"kind": "\w+", "pins": (\{[^}]*\})/.exec(line);
        if (jack) {
            jacks[jack[1]] = JSON.parse(jack[2]);
        }
    });
    return {id: /^ID = "([^"]+)"$/m.exec(text)[1], jacks};
};

const fits = part => PORTS.filter(port => isPortCompatible(port, moduleById(part))).map(port => port.label);

describe('the board file', () => {
    test('jacks and pins are the ones the library on the board uses', () => {
        const library = libraryBoard();
        expect(library.id).toBe(board.id);
        const libraryName = port => port.library || port.label;
        // The NET light is kept for Studio's own use: it will show Cloud's state.
        expect(PORTS.map(libraryName).concat('NET')
            .sort()).toEqual(Object.keys(library.jacks).sort());
        PORTS.filter(port => port.pins.length).forEach(port => {
            const pins = library.jacks[libraryName(port)];
            const named = Object.assign({}, port.ultra, port.motors && {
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

    test('every part has a jack, and the first choice is one that fits', () => {
        expect(board.parts.filter(id => !moduleById(id))).toEqual([]);
        const lost = board.parts.filter(id =>
            !isPortCompatible(portById(pickPortForModule(moduleById(id), {})), moduleById(id)));
        expect(lost).toEqual([]);
        expect(board.parts.filter(id => !usualJack(moduleById(id)))).toEqual([]);
        Object.keys(board.prefer).forEach(key => board.prefer[key].forEach(id => {
            expect(portById(id)).toBeTruthy();
        }));
    });

    test('there is a sentence for where each sort of part goes, with the jacks that take it', () => {
        const kinds = board.parts.map(id => neededKind(moduleById(id))).filter(kind => kind !== 'onboard');
        expect(Object.keys(board.goesInto).sort()).toEqual([...new Set(kinds)].sort());
        Object.keys(board.goesInto).forEach(kind => {
            const sentence = board.goesInto[kind]('Part');
            const jacks = PORTS.filter(port => port.takes.indexOf(kind) !== -1).map(port => port.label);
            expect([kind, sentence.match(/\b[A-Z0-9]*(D|\d)\b/g)]).toEqual([kind, jacks]);
        });
    });

    test('a wrong jack always says something useful', () => {
        PORTS.forEach(port => {
            expect(compatibilityHint(port, null)).toBe(port.about);
            MODULES.forEach(mod => {
                const hint = compatibilityHint(port, mod);
                expect(hint).toMatch(/^[A-Z0-9].{10,}/);
                expect(hint).not.toMatch(/undefined|null/);
            });
        });
    });

    test('the drawing has every jack and every part of the board, at its own place', () => {
        const [x, y, w, h] = BOARD_ART.box;
        expect([x, y]).toEqual([0, 0]);
        expect(w).toBeCloseTo(BOARD.w, 0);
        // The artwork may be a little longer than the board: the USB socket sticks out.
        expect(h).toBeGreaterThanOrEqual(BOARD.h);
        const centres = PORTS.map(port => {
            const {footprint: fp, cardX, cardY} = portPosition(port);
            const at = {x: fp.x + (fp.w / 2), y: fp.y + (fp.d / 2)};
            expect(at.x > 0 && at.x < BOARD.w && at.y > 0 && at.y < BOARD.h).toBe(true);
            [cardX, cardY].forEach(n => expect(Number.isFinite(n)).toBe(true));
            if (port.kind === 'onboard') {
                const card = connectionBox({moduleId: 'led', portId: port.id});
                expect(card.y).toBeGreaterThan(BOARD.y + BOARD.h);
                expect(card.x).toBeGreaterThanOrEqual(SCENE.x);
                expect(card.x + card.w).toBeLessThanOrEqual(SCENE.x + SCENE.w);
                expect(card.y + card.h).toBeLessThanOrEqual(SCENE.y + SCENE.h);
            }
            return `${Math.round(at.x)},${Math.round(at.y)}`;
        });
        expect(new Set(centres).size).toBe(centres.length);
        // Copper runs to every jack: one line for each signal wire (GND and VCC are not drawn).
        PORTS.filter(port => port.kind !== 'onboard').forEach(port => {
            const copper = TRACES.filter(trace => trace.id === port.id);
            expect([port.id, copper.length, copper[0].lines.length]).toEqual([port.id, 1, port.pins.length]);
        });
        LEDS.filter(led => led.mode === 'part').forEach(led => expect(portById(led.port)).toBeTruthy());
    });

    test('every part that plugs into a jack is drawn as its module; the ones on the board have a card', () => {
        board.parts.forEach(id => PORTS.filter(port => isPortCompatible(port, moduleById(id))).forEach(port => {
            expect([id, port.id, hasModuleArt(id, port)]).toEqual([id, port.id, port.kind !== 'onboard']);
        }));
    });
});

describe('what goes where', () => {
    test('on/off parts share D1–D3 with the distance sensor; voltage sensors go into A1 and A2', () => {
        ['servo', 'buzzer', 'relay', 'dht', 'ir', 'ldr', 'flame', 'ultra'].forEach(id => {
            expect([id, fits(id)]).toEqual([id, ['D1', 'D2', 'D3']]);
        });
        ['soil', 'mq2'].forEach(id => expect([id, fits(id)]).toEqual([id, ['A1', 'A2']]));
        expect(fits('l293d')).toEqual(['MD']);
        expect(compatibilityHint(portById('A1'), moduleById('servo'))).toBe('The Servo Motor goes into D1, D2 or D3');
    });

    test('I2C parts use both jacks, then share the first', () => {
        const oled = moduleById('oled');
        expect(pickPortForModule(oled, {})).toBe('I2C1');
        expect(pickPortForModule(oled, {I2C1: true})).toBe('I2C2');
        expect(pickPortForModule(oled, {I2C1: true, I2C2: true})).toBe('I2C1');
    });

    test('parts it has no jack for are refused, with the reason', () => {
        ['stepper', 'rfid', 'hc05', 'relay4', 'pot'].forEach(id => {
            expect(fits(id)).toEqual([]);
            expect(pickPortForModule(moduleById(id), {})).toBeNull();
        });
        expect(compatibilityHint(portById('D1'), moduleById('hc05')))
            .toBe('HC-05 Bluetooth does not work with this board');
    });

    test('the LED and the button plug into D1–D3; the board has one of each as well', () => {
        const [led, btn] = ['led', 'btn'].map(moduleById);
        expect(fits('led')).toEqual(['D1', 'D2', 'D3', 'USR']);
        expect(fits('btn')).toEqual(['D1', 'D2', 'D3', 'BOOT']);
        const jacks = {D1: true, D2: true, D3: true};
        expect(pickPortForModule(led, {D1: true})).toBe('D2');
        expect(pickPortForModule(led, jacks)).toBe('USR');
        expect(pickPortForModule(led, Object.assign({USR: true}, jacks))).toBeNull();
        expect(compatibilityHint(portById('A1'), btn))
            .toBe('The Push Button goes into D1, D2 or D3, or use BOOT on the board');
        expect(compatibilityHint(portById('BTN'), null)).toBe('BOOT: the button on the board');
        // Nothing else goes on the light, and Bluetooth goes into no jack.
        expect(board.parts.filter(id => isPortCompatible(portById('USR'), moduleById(id)))).toEqual(['led']);
        expect(fits('ble')).toEqual(['ESP']);
        expect([led, btn].filter(canRepeat)).toEqual([led, btn]);
    });

    test('they never keep another part out of a jack', () => {
        const parts = ['led', 'btn', 'servo', 'relay'].map(moduleById);
        expect(pickPorts(parts)).toEqual(['D3', 'BTN', 'D1', 'D2']);
        expect(pickPorts(parts, {D1: true, D2: true})).toEqual(['USR', 'BTN', 'D3', null]);
        expect(pickPorts([null, moduleById('servo')])).toEqual([null, 'D1']);
    });
});

describe('the ready-made projects', () => {
    test('use the board\'s parts and jacks, and their programs miss nothing', () => {
        expect(TEMPLATES.length).toBeGreaterThan(45);
        TEMPLATES.forEach(t => {
            t.connections.forEach(c => {
                expect(board.parts).toContain(c.moduleId);
                expect(isPortCompatible(portById(c.portId), moduleById(c.moduleId))).toBe(true);
            });
            expect(generatePython(t.connections, t.program)).not.toMatch(/unknown block|not on the board/);
        });
        expect(templateById('rfid-door')).toBeNull();
    });

    test('the first ones have an LED and a button on a cable', () => {
        const first = quickStartTemplates().slice(0, 2);
        expect(first.map(t => [t.id, t.connections.map(c => [c.portId, c.pin])])).toEqual([
            ['led-blink', [['D1', '17']]],
            ['button-lamp', [['D1', '17'], ['D2', '14']]]
        ]);
        const lamp = generatePython(first[1].connections, first[1].program);
        expect(lamp).toContain('btn = tinkerbit.Button("D1")');
        expect(lamp).toContain('led = tinkerbit.Led("D2")');
    });

    test('none of them needs the light or the button of the board itself', () => {
        const own = TEMPLATES.filter(t => t.connections.some(c => ['USR', 'BTN'].indexOf(c.portId) !== -1));
        expect(own.map(t => t.id)).toEqual([]);
    });

    test('programs say which board they are for and name its jacks', () => {
        const garden = templateById('smart-garden');
        const code = generatePython(garden.connections, garden.program);
        expect(code).toMatch(/^# Made with TinkerBit Beginner Studio for the TinkerBit ESP32-S3 RJ11 kit\./);
        expect(code).toContain('soil = tinkerbit.Soil("A1")');
        expect(code).toContain('relay = tinkerbit.Relay("D1")');
    });
});

describe('in Studio', () => {
    let api;
    let root;
    const Probe = () => {
        api = useStudio();
        return null;
    };

    beforeEach(() => {
        Object.defineProperty(window, 'localStorage', {
            value: {getItem: () => null, setItem: () => {}, removeItem: () => {}},
            configurable: true,
            writable: true
        });
        jest.useFakeTimers();
        root = document.createElement('div');
        act(() => {
            ReactDOM.render(<StudioProvider user={null}><Probe /></StudioProvider>, root);
        });
    });

    afterEach(() => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        jest.useRealTimers();
    });

    test('a wrong jack is explained, the right one is used, and a ready-made project is wired', () => {
        act(() => api.selectModule('servo'));
        act(() => api.connectToPort('A1'));
        expect(api.wireHint).toBe('The Servo Motor goes into D1, D2 or D3');
        act(() => api.connectToPort('D2'));
        expect(api.connections).toMatchObject([{moduleId: 'servo', portId: 'D2', pin: '14'}]);
        expect(api.generatedCode).toContain('tinkerbit.Servo("D2")');
        act(() => api.loadTemplate('smart-garden'));
        expect(api.connections.map(c => c.portId)).toEqual(['A1', 'D1']);
    });

    test('A1 and A2 work with Cloud on', () => {
        act(() => api.selectModule('cloud'));
        expect(api.wireHint).toBe('Cloud added.');
        act(() => api.selectModule('soil'));
        act(() => api.connectToPort('A2'));
        expect(api.connections.map(c => [c.moduleId, c.portId])).toEqual([['cloud', 'ONBOARD'], ['soil', 'A2']]);
    });

    const plug = (part, jack) => {
        act(() => api.selectModule(part));
        act(() => api.connectToPort(jack));
    };

    test('an LED and a button plug in like any other part, more than one of each', () => {
        plug('btn', 'D1');
        plug('led', 'D2');
        expect(api.wireHint).toBeNull();
        plug('led', 'D3');
        expect(api.wireHint).toBe('LED 2 added. It has its own blocks and reading.');
        expect(api.connections.map(c => [c.moduleId, c.portId, c.pin]))
            .toEqual([['btn', 'D1', '17'], ['led', 'D2', '14'], ['led', 'D3', '39']]);
        expect(api.generatedCode).toContain('btn = tinkerbit.Button("D1")');
        plug('btn', 'USR');
        expect(api.wireHint).toBe('The Push Button goes into D1, D2 or D3, or use BOOT on the board');
        expect(api.connections.length).toBe(3);
    });

    test('without the modules, the board\'s own light and button do, also with Cloud on', () => {
        plug('led', 'USR');
        expect(api.wireHint).toBe('USR: the light on the board, no cable needed');
        expect(api.flashPortId).toBe('USR');
        act(() => api.selectModule('cloud'));
        plug('btn', 'BTN');
        expect(api.wireHint).toBe('BOOT: the button on the board, no cable needed');
        expect(api.selectedModule).toBeNull();
        expect(api.connections.map(c => [c.moduleId, c.portId, c.pin]))
            .toEqual([['led', 'USR', '47'], ['cloud', 'ONBOARD', '-'], ['btn', 'BTN', '0']]);
        expect(api.program.map(b => b.type)).toEqual([moduleById('led').actions[0].type, 'if_then']);
        // Three cards below the board, none over another.
        const boxes = api.connections.map(c => connectionBox(c, c.offsetX, c.offsetY)).sort((a, b) => a.x - b.x);
        expect(boxes[0].x + boxes[0].w).toBeLessThanOrEqual(boxes[1].x);
        expect(boxes[1].x + boxes[1].w).toBeLessThanOrEqual(boxes[2].x);
        // There is one light on the board; a second LED is a module.
        plug('led', 'USR');
        expect(api.wireHint).toBe('USR already has a part plugged in');
        act(() => api.connectToPort('D1'));
        expect(api.connections[3]).toMatchObject({moduleId: 'led', portId: 'D1', n: 2});
    });
});
