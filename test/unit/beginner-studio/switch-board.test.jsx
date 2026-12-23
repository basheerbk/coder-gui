import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {connectionBox} from '../../../src/beginner-studio/components/build/ModuleArt.jsx';
import BoardChip from '../../../src/beginner-studio/components/build/BoardChip.jsx';
import AccountMenu from '../../../src/beginner-studio/components/layout/AccountMenu.jsx';
import BoardDialog from '../../../src/beginner-studio/components/layout/BoardDialog.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {BOARDS, DEFAULT_BOARD, boardById, setActiveBoard} from '../../../src/beginner-studio/domain/boards';
import {hasCloud} from '../../../src/beginner-studio/domain/cloud';
import {moduleById} from '../../../src/beginner-studio/domain/modules';
import {isPortCompatible, neededKind, portById} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {moveToBoard} from '../../../src/beginner-studio/domain/switchBoard';
import {templatesFor} from '../../../src/beginner-studio/domain/templates';
import {createBlock} from '../../../src/beginner-studio/domain/tree';

let mockUpload;
jest.mock('../../../src/beginner-studio/context/UploadContext.jsx', () => ({useUpload: () => mockUpload}));

const MAKER = boardById('maker-esp32');
const S3 = boardById('tinkerbit-s3');

const memoryStorage = () => {
    const data = {};
    return {
        getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
        setItem: (k, v) => {
            data[k] = String(v);
        },
        removeItem: k => {
            delete data[k];
        }
    };
};

const cids = blocks => blocks.reduce((all, b) =>
    all.concat(b.cid ? [b.cid] : [], cids(b.children || []), cids(b.elseChildren || [])), []);

afterEach(() => setActiveBoard(DEFAULT_BOARD.id));

/** Every part is in a jack that takes it, alone unless it is an I2C part. */
const problemsOn = (connections, board) => {
    const cloudOn = hasCloud(connections);
    const problems = [];
    connections.forEach((conn, i) => {
        const mod = moduleById(conn.moduleId);
        const port = portById(conn.portId, board);
        const others = connections.filter((c, j) => j !== i);
        const used = {};
        others.forEach(c => {
            used[c.portId] = true;
        });
        if (!port || port.id !== conn.portId || conn.pin !== port.pin ||
            !isPortCompatible(port, mod, used, cloudOn, board)) {
            problems.push(`${conn.moduleId} in ${conn.portId}`);
        } else if (others.some(c => c.portId === conn.portId) && neededKind(mod, board) !== 'i2c') {
            problems.push(`${conn.moduleId} shares ${conn.portId}`);
        }
    });
    return problems;
};

describe('moving a project to another board', () => {
    BOARDS.forEach(from => BOARDS.filter(to => to !== from).forEach(to => {
        test(`every ready-made project of the ${from.name} becomes one that runs on the ${to.name}`, () => {
            const wrong = [];
            let whole = 0;
            templatesFor(from).forEach(tpl => {
                const {connections, program, removed} = moveToBoard(tpl, to);
                expect(connections.length + removed.length).toBe(tpl.connections.length);
                const gone = removed.map(c => c.id);
                const left = cids(program);
                const problems = problemsOn(connections, to).concat(gone.filter(id => left.indexOf(id) !== -1));
                if (!removed.length) {
                    whole += 1;
                    expect(cids(program)).toEqual(cids(tpl.program));
                    setActiveBoard(to.id);
                    const code = generatePython(connections, program);
                    problems.push(...(code.match(/unknown block|not on the board/g) || []));
                    expect(code).toContain(`for the ${to.name} RJ11 kit`);
                    setActiveBoard(from.id);
                }
                if (problems.length) {
                    wrong.push([tpl.id, problems]);
                }
            });
            expect(wrong).toEqual([]);
            expect(whole).toBeGreaterThan(20);
        });
    }));

    const wire = (moduleId, portId, more) => Object.assign({id: moduleId, moduleId, portId, pin: 'x'}, more);

    test('a part keeps a jack of the same name, and the others go where they fit', () => {
        const connections = [wire('soil', 'A2'), wire('servo', 'D13'), wire('oled', 'I2C', {offsetX: 40, bendX: 9})];
        const moved = moveToBoard({connections, program: []}, S3).connections;
        expect(moved.map(c => c.portId)).toEqual(['A2', expect.stringMatching(/^D[123]$/), expect.stringMatching(/^I2C[12]$/)]);
        expect(moved.map(c => c.pin)).toEqual(moved.map(c => portById(c.portId, S3).pin));
        // The old card positions belong to the old picture.
        expect(moved[2]).toMatchObject({offsetX: 0, offsetY: 0, bendX: null, bendY: null});
        expect(connections[2]).toMatchObject({portId: 'I2C', offsetX: 40});
    });

    test('parts with no place are left out with their blocks, also inside an If', () => {
        const connections = [wire('stepper', 'STEPPER'), wire('servo', 'D13')];
        const spin = createBlock('stepper_steps', {cid: 'stepper'});
        const turn = createBlock('servo_angle', {cid: 'servo'});
        const program = [createBlock('if_then', {children: [spin, turn], elseChildren: [spin]}), spin];
        const {connections: kept, program: blocks, removed} = moveToBoard({connections, program}, S3);
        expect(removed.map(c => c.id)).toEqual(['stepper']);
        expect(kept.map(c => c.id)).toEqual(['servo']);
        expect(cids(blocks)).toEqual(['servo']);
    });

    test('with more parts than jacks, the ones that do not fit are left out', () => {
        const connections = ['D13', 'D5', 'A1', 'A2', 'A3'].map((portId, i) =>
            wire('buzzer', portId, {id: `b${i}`, n: i + 1}));
        const {connections: kept, removed} = moveToBoard({connections, program: []}, S3);
        expect(kept.map(c => c.portId).sort()).toEqual(['D1', 'D2', 'D3']);
        expect(removed).toHaveLength(2);
        expect(problemsOn(kept, S3)).toEqual([]);
    });

    test('on the board it is already for, a project keeps every jack, also one that I2C parts share', () => {
        BOARDS.forEach(board => templatesFor(board).forEach(tpl => {
            const {connections, program, removed} = moveToBoard(tpl, board);
            expect([tpl.id, connections.map(c => c.portId), removed.length])
                .toEqual([tpl.id, tpl.connections.map(c => c.portId), 0]);
            expect(program).toBe(tpl.program);
        }));
        const pin = id => ({pin: portById(id, MAKER).pin});
        const shared = [wire('oled', 'I2C', pin('I2C')), wire('mpu6050', 'I2C', pin('I2C')), wire('pulse', 'I2C1', pin('I2C1'))];
        const {connections} = moveToBoard({connections: shared, program: []}, MAKER);
        expect(connections.map(c => c.portId)).toEqual(['I2C', 'I2C', 'I2C1']);
        expect(problemsOn(connections, MAKER)).toEqual([]);
        // The check itself: two parts that are not on the I2C bus may not share.
        expect(problemsOn([wire('servo', 'D1', {pin: portById('D1', S3).pin}),
            wire('buzzer', 'D1', {pin: portById('D1', S3).pin})], S3)).toHaveLength(2);
    });

    test('jacks that Cloud switches off on the new board are not used', () => {
        const connections = [wire('soil', 'A1'), wire('cloud', 'ONBOARD')];
        expect(moveToBoard({connections, program: []}, MAKER).removed.map(c => c.id)).toEqual(['soil']);
        expect(moveToBoard({connections: [connections[0]], program: []}, MAKER).removed).toEqual([]);
    });
});

describe('choosing a board in Studio', () => {
    let root;
    let studio;

    const Probe = () => {
        studio = useStudio();
        return null;
    };
    const render = () => {
        act(() => {
            ReactDOM.render((
                <StudioProvider user={null}>
                    <Probe />
                    <BoardChip />
                    <AccountMenu />
                    <BoardDialog />
                </StudioProvider>
            ), root);
        });
    };
    const click = el => act(() => {
        el.dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });
    const buttons = () => [...document.querySelectorAll('button')];
    const button = label => buttons().find(b => b.textContent === label);
    const chip = () => buttons().find(b => /^Board: /.test(b.getAttribute('aria-label')));
    const card = board => buttons().find(b => b.getAttribute('aria-pressed') && b.textContent.indexOf(board.name) === 0);
    const dialog = () => document.querySelector('[role="dialog"]');

    let clock;
    beforeEach(() => {
        clock = 1000;
        jest.spyOn(Date, 'now').mockImplementation(() => clock);
        Object.defineProperty(window, 'localStorage', {value: memoryStorage(), configurable: true, writable: true});
        mockUpload = {busy: false, connected: false, pluggedIn: null};
        root = document.createElement('div');
        document.body.appendChild(root);
    });

    afterEach(() => {
        ReactDOM.unmountComponentAtNode(root);
        root.remove();
        Date.now.mockRestore();
    });

    const plug = ids => ids.forEach(id => {
        act(() => studio.selectModule(id));
        if (studio.selectedModule) {
            const mod = moduleById(id);
            const used = {};
            studio.connections.forEach(c => {
                used[c.portId] = true;
            });
            const port = boardById(studio.board).ports.find(p => !used[p.id] && isPortCompatible(p, mod, used, false));
            act(() => studio.connectToPort(port.id));
        }
    });

    test('an empty project changes at once, and the choice is remembered for new projects', () => {
        render();
        expect(chip().textContent).toBe('Maker ESP32');
        click(chip());
        expect(dialog().textContent).toMatch(/Choose your board/);
        expect(card(MAKER).getAttribute('aria-pressed')).toBe('true');
        click(card(S3));
        expect(dialog()).toBeNull();
        expect(chip().textContent).toBe('TinkerBit ESP32-S3');
        expect(studio.board).toBe(S3.id);
        expect(studio.generatedCode).toContain('for the TinkerBit ESP32-S3 RJ11 kit');

        ReactDOM.unmountComponentAtNode(root);
        render();
        expect(studio.board).toBe(S3.id);
    });

    test('with parts plugged in it says what will be unplugged first; Undo brings everything back', () => {
        render();
        plug(['stepper', 'servo', 'led']);
        clock += 5000;
        const before = {board: studio.board, connections: studio.connections, program: studio.program};
        expect(before.connections.map(c => c.moduleId)).toEqual(['stepper', 'servo', 'led']);

        click(chip());
        click(card(S3));
        expect(studio.board).toBe(MAKER.id);
        expect(dialog().textContent).toMatch(/Switch to the TinkerBit ESP32-S3\?.*has no place for:Stepper/);
        expect(dialog().textContent).not.toMatch(/Servo/);
        click(button('Cancel'));
        expect(dialog()).toBeNull();
        expect(studio.connections).toBe(before.connections);

        click(chip());
        click(card(S3));
        click(button('Switch board'));
        expect(dialog()).toBeNull();
        expect(studio.board).toBe(S3.id);
        expect(studio.connections.map(c => c.moduleId)).toEqual(['servo', 'led']);
        expect(problemsOn(studio.connections, S3)).toEqual([]);
        const boxes = studio.connections.map(c => connectionBox(c, c.offsetX, c.offsetY));
        expect(boxes[0].x + boxes[0].w < boxes[1].x || boxes[1].x + boxes[1].w < boxes[0].x ||
            boxes[0].y + boxes[0].h < boxes[1].y || boxes[1].y + boxes[1].h < boxes[0].y).toBe(true);

        act(() => studio.undo());
        expect(studio.board).toBe(MAKER.id);
        expect(studio.connections).toBe(before.connections);
        expect(studio.program).toBe(before.program);
        expect(chip().textContent).toBe('Maker ESP32');
        act(() => studio.redo());
        expect(studio.board).toBe(S3.id);
        expect(studio.connections.map(c => c.moduleId)).toEqual(['servo', 'led']);
    });

    test('when every part fits it says so', () => {
        render();
        plug(['servo']);
        click(chip());
        click(card(S3));
        expect(dialog().textContent).toMatch(/All your parts work with this board/);
        expect(dialog().textContent).not.toMatch(/no place/);
    });

    test('pressing the board the project already has just closes the list', () => {
        render();
        plug(['servo']);
        const {connections} = studio;
        click(chip());
        click(card(MAKER));
        expect(dialog()).toBeNull();
        expect(studio.connections).toBe(connections);
    });

    test('the account menu opens it too, and it shows which board is plugged in', () => {
        mockUpload = {busy: false, connected: true, pluggedIn: S3};
        render();
        click(document.querySelector('button[aria-haspopup="menu"]'));
        click(button('Change board'));
        expect(card(MAKER).textContent).toMatch(/This project$/);
        expect(card(S3).textContent).toMatch(/Plugged in$/);
        act(() => {
            document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
        });
        expect(dialog()).toBeNull();
    });

    test('nothing can be chosen while the board is busy', () => {
        mockUpload = {busy: true, connected: true, pluggedIn: null};
        render();
        click(chip());
        expect(card(S3).disabled).toBe(true);
        expect(dialog().textContent).toMatch(/Your board is busy/);
        click(card(S3));
        expect(studio.board).toBe(MAKER.id);
    });
});
