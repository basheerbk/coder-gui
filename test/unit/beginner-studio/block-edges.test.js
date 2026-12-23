import {blockMeta, paletteChipMeta} from '../../../src/beginner-studio/domain/blockMeta';
import {appendBlock} from '../../../src/beginner-studio/domain/tree';
import {buildSensorOptions, buildValueOptions} from '../../../src/beginner-studio/domain/condition';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {dark} from '../../../src/beginner-studio/domain/tokens';

const conn = (id, moduleId, portId) => ({id, moduleId, portId});
const block = (type, params, extra) => Object.assign({uid: `${type}_1`, type, params: params || {}}, extra);

describe('card reader conditions', () => {
    // Any jack will do here: the program only needs its name.
    const wires = [conn('r1', 'rfid', 'MD'), conn('s1', 'servo', 'A1')];
    const ifCard = (params, children, elseChildren) =>
        block('if_then', Object.assign({sensor: 'rfidUid'}, params), {children, elseChildren});

    test('the card reader is a yes/no sensor that reads "Card is tapped"', () => {
        const [card] = buildSensorOptions(wires);
        expect(card).toMatchObject({id: 'rfidUid', boolean: true, label: 'Card', phrase: 'is tapped'});
    });

    test('a card condition checks for a card, even in an old project with "<"', () => {
        [{op: 'is', value: 0}, {op: '<', value: 500}].forEach(params => {
            expect(generatePython(wires, [ifCard(params, [], [])])).toContain('if len(rfidUid) > 0:');
        });
    });

    test('a door only unlocks while a card is tapped: the reader is asked again on every pass', () => {
        const turn = angle => [block('set_angle', {angle}, {cid: 's1'})];
        const full = generatePython(wires, [ifCard({op: 'is', value: 0}, turn(90), turn(0))]);
        const code = full.slice(full.indexOf('while True:'));
        const asked = code.indexOf('rfidUid = rfid.card()');
        const check = code.indexOf('if len(rfidUid) > 0:');
        expect(asked).toBeGreaterThan(-1);
        expect(asked).toBeLessThan(check);
        const otherwise = code.indexOf('\n    else:', check);
        expect(code.slice(check, otherwise)).toContain('servo.angle(90)');
        expect(code.slice(otherwise)).toContain('servo.angle(0)');
    });
});

describe('number settings', () => {
    const servo = [conn('s1', 'servo', 'A1')];

    test('a servo set to 0 degrees really goes to 0', () => {
        expect(generatePython(servo, [block('set_angle', {angle: 0}, {cid: 's1'})])).toContain('servo.angle(0)');
    });

    test('angles outside 0–180 are clamped', () => {
        expect(generatePython(servo, [block('set_angle', {angle: 500}, {cid: 's1'})])).toContain('servo.angle(180)');
    });

    test('a negative wait is no wait; an empty one waits 1 second', () => {
        expect(generatePython([], [block('wait', {seconds: -2})])).toContain('time.sleep_ms(0)');
        expect(generatePython([], [block('wait', {seconds: ''})])).toContain('time.sleep_ms(1000)');
    });

    test('repeat counts are whole numbers within range', () => {
        expect(generatePython([], [block('repeat', {count: 2.6}, {children: []})])).toContain('in range(3):');
        expect(generatePython([], [block('repeat', {count: 99999}, {children: []})])).toContain('in range(1000):');
    });
});

describe('values are always ones the program has', () => {
    test('printing a value that does not exist is skipped instead of stopping the program', () => {
        const code = generatePython([], [block('serial_var', {varName: 'value'})]);
        expect(code).not.toContain('str(value)');
        expect(code).toContain('pick a value');
    });

    test('an If whose sensor was unplugged never runs instead of stopping the program', () => {
        const wires = [conn('l1', 'led', 'A1')];
        const program = [block('if_then', {sensor: 'distance', op: '<', value: 20}, {children: [], elseChildren: []})];
        const code = generatePython(wires, program);
        expect(code).toContain('if False:');
        expect(code).toContain('a sensor that is not on the board any more');
    });

    test('Bluetooth messages can be shown as a value', () => {
        const ids = buildValueOptions([conn('h1', 'hc05', 'MD')]).map(o => o.id);
        expect(ids).toContain('hc05Line');
    });
});

describe('adding blocks', () => {
    test('a block added into an If that was deleted lands at the end instead of vanishing', () => {
        const program = [block('wait', {seconds: 1})];
        const next = appendBlock(program, block('set_on', {on: true}), {parentId: 'gone', branch: 'children'});
        expect(next.map(b => b.type)).toEqual(['wait', 'set_on']);
    });

    test('palette chips use the same words as the placed block', () => {
        expect(paletteChipMeta('set_on', {moduleId: 'relay'}).label).toBe('Turn relay on or off');
        expect(paletteChipMeta('print_soil', {moduleId: 'soil'}).label).toBe('Write soil moisture');
        expect(paletteChipMeta('wait').label).toBe('Wait');
    });
});

describe('block colours', () => {
    test('Wait stands out from the If around it, and no part reuses the control orange', () => {
        const ifMeta = blockMeta(block('if_then'), [], dark);
        const waitMeta = blockMeta(block('wait'), [], dark);
        expect(waitMeta.color).not.toBe(ifMeta.color);
        const relay = blockMeta(block('set_on', {}, {cid: 'r1'}), [conn('r1', 'relay', 'A1')], dark);
        expect(relay.color).not.toBe(ifMeta.color);
        expect(relay.partName).toBe('relay');
    });
});
