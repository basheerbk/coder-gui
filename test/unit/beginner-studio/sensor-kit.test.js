import {MODULE_ART} from '../../../src/beginner-studio/assets/hub';
import {buildSensorOptions} from '../../../src/beginner-studio/domain/condition';
import {moduleById} from '../../../src/beginner-studio/domain/modules';
import {pickPortForModule} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {templateById} from '../../../src/beginner-studio/domain/templates';

const READY = ['ir', 'ldr', 'flame', 'buzzer'];
// No module of these was checked with the board yet.
const WAITING = ['pir', 'reed', 'water', 'pump', 'solenoid'];
const conn = (id, moduleId, portId) => ({id, moduleId, portId});
const ifBlock = (sensor, children, elseChildren) => ({
    uid: 'if1',
    type: 'if_then',
    params: {sensor, op: 'is', value: 0},
    children: children || [],
    elseChildren: elseChildren || []
});

describe('sensor kit parts', () => {
    test('every part is in the catalogue with a picture; the ones that are ready have a jack', () => {
        READY.concat(WAITING).forEach(id => {
            expect(moduleById(id)).not.toBeNull();
            expect(MODULE_ART[id]).toBeDefined();
        });
        READY.forEach(id => expect([id, pickPortForModule(moduleById(id), {})]).toEqual([id, 'D1']));
        WAITING.forEach(id => expect([id, pickPortForModule(moduleById(id), {})]).toEqual([id, null]));
    });

    test('old aliases now open the real parts', () => {
        expect(moduleById('pir').name).toBe('PIR Motion Sensor');
        expect(moduleById('buzz').id).toBe('buzzer');
    });

    test('every on/off sensor is asked whether it detects something, just before the If', () => {
        const parts = {
            ir: ['Obstacle', 'obstacleNear'],
            reed: ['Reed', 'magnetNear'],
            flame: ['Flame', 'flameSeen'],
            pir: ['Pir', 'motionSeen'],
            ldr: ['Light', 'isDark']
        };
        Object.keys(parts).forEach(id => {
            const [name, value] = parts[id];
            const code = generatePython([conn('s1', id, 'D1')], [ifBlock(value)]);
            expect(code).toContain(`${id} = tinkerbit.${name}("D1")`);
            const asked = code.indexOf(`${value} = int(${id}.detected())`);
            expect(asked).toBeGreaterThan(-1);
            expect(asked).toBeLessThan(code.indexOf(`if ${value}:`));
        });
    });

    test('on/off sensors offer a yes/no condition with a friendly phrase', () => {
        const [option] = buildSensorOptions([conn('s1', 'pir', 'D1')]);
        expect(option).toMatchObject({id: 'motionSeen', boolean: true, label: 'Motion sensor', phrase: 'sees movement'});
    });

    test('the buzzer beeps for as long as the block says', () => {
        const code = generatePython([conn('b1', 'buzzer', 'D1')], [{uid: 'bp', type: 'beep', cid: 'b1', params: {ms: 300}}]);
        expect(code).toContain('    buzzer.on()\n    time.sleep_ms(300)\n    buzzer.off()\n');
    });

    test('the water sensor is read as a number', () => {
        const code = generatePython(
            [conn('w1', 'water', 'A1')],
            [{uid: 'if1', type: 'if_then', params: {sensor: 'waterLevel', op: '>', value: 1000}, children: [], elseChildren: []}]
        );
        expect(code).toContain('waterLevel = water.read()');
        expect(code).toContain('if waterLevel > 1000:');
    });
});

describe('sensor kit projects', () => {
    test('the night light is on while it is dark, the fire alarm sounds while it sees a flame', () => {
        [['night-light', 'isDark', 'led'], ['fire-alarm', 'flameSeen', 'buzzer']].forEach(([id, sensor, part]) => {
            const t = templateById(id);
            const {cid} = t.program[0].children[0];
            expect(t.connections.find(c => c.id === cid).moduleId).toBe(part);
            expect(t.program[0].params.sensor).toBe(sensor);
            expect(t.program[0].children.map(b => [b.type, b.params.on])).toEqual([['set_on', true]]);
            expect(t.program[0].elseChildren.map(b => [b.type, b.params.on])).toEqual([['set_on', false]]);
        });
    });

    test('the smart garden pumps in short bursts', () => {
        const t = templateById('smart-garden');
        const code = generatePython(t.connections, t.program);
        expect(code).toMatch(/if soilMoisture < 40:\n +relay\.on\(\)\n[^]*time\.sleep_ms\(2000\)\n +relay\.off\(\)/);
    });

    test('projects with the parts that are ready build; the others are not offered', () => {
        ['doorbell', 'hand-detector', 'hand-gate', 'night-light', 'fire-alarm'].forEach(id => {
            const t = templateById(id);
            expect(t).not.toBeNull();
            expect(generatePython(t.connections, t.program)).not.toContain('unknown block');
        });
        ['motion-alarm', 'door-alarm', 'flood-alarm', 'plant-waterer', 'button-lock', 'cloud-motion', 'cloud-door']
            .forEach(id => expect([id, templateById(id)]).toEqual([id, null]));
    });
});
