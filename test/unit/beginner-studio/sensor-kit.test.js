import {MODULE_ART} from '../../../src/beginner-studio/assets/hub';
import {lockedPortParts} from '../../../src/beginner-studio/domain/cloud';
import {telemetryReadings} from '../../../src/beginner-studio/domain/cloudReadings';
import {buildSensorOptions} from '../../../src/beginner-studio/domain/condition';
import {moduleById} from '../../../src/beginner-studio/domain/modules';
import {fitsWithCloud, pickPortForModule} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {templateById} from '../../../src/beginner-studio/domain/templates';

const NEW_PARTS = ['ir', 'pir', 'reed', 'ldr', 'flame', 'water', 'buzzer', 'pump', 'solenoid'];
const conn = (id, moduleId, portId) => ({id, moduleId, portId});
const ifBlock = (sensor, children, elseChildren) => ({
    uid: 'if1',
    type: 'if_then',
    params: {sensor, op: 'is', value: 0},
    children: children || [],
    elseChildren: elseChildren || []
});

describe('sensor kit parts', () => {
    test('every new part is in the catalogue, has board art and a jack', () => {
        NEW_PARTS.forEach(id => {
            expect(moduleById(id)).not.toBeNull();
            expect(MODULE_ART[id]).toBeDefined();
            expect(pickPortForModule(moduleById(id), {}, false)).toBe(id === 'water' ? 'A1' : 'D13');
        });
    });

    test('on/off parts work with Cloud; the water sensor needs an A port', () => {
        NEW_PARTS.filter(id => id !== 'water').forEach(id => {
            expect(fitsWithCloud(moduleById(id))).toBe(true);
        });
        expect(fitsWithCloud(moduleById('water'))).toBe(false);
        expect(pickPortForModule(moduleById('water'), {}, false)).toBe('A1');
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
            const code = generatePython([conn('s1', id, 'A1')], [ifBlock(value)]);
            expect(code).toContain(`${id} = tinkerbit.${name}("A1")`);
            const asked = code.indexOf(`${value} = int(${id}.detected())`);
            expect(asked).toBeGreaterThan(-1);
            expect(asked).toBeLessThan(code.indexOf(`if ${value}:`));
        });
    });

    test('on/off sensors offer a yes/no condition with a friendly phrase', () => {
        const [option] = buildSensorOptions([conn('s1', 'pir', 'A1')]);
        expect(option).toMatchObject({id: 'motionSeen', boolean: true, label: 'Motion sensor', phrase: 'sees movement'});
    });

    test('the buzzer beeps for as long as the block says', () => {
        const code = generatePython([conn('b1', 'buzzer', 'A1')], [{uid: 'bp', type: 'beep', cid: 'b1', params: {ms: 300}}]);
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
    test('the door alarm sounds when the magnet moves away', () => {
        const t = templateById('door-alarm');
        const [check] = t.program;
        expect(check.params.sensor).toBe('magnetNear');
        expect(check.children.map(b => [b.type, b.params.on])).toEqual([['set_on', false]]);
        expect(check.elseChildren.map(b => [b.type, b.params.on])).toEqual([['set_on', true]]);
    });

    test('the plant waterer pumps in short bursts', () => {
        const t = templateById('plant-waterer');
        const code = generatePython(t.connections, t.program);
        expect(code).toContain('if soilMoisture < 40:');
        expect(code).toContain('time.sleep_ms(2000)');
        expect(code).toContain('time.sleep_ms(5000)');
    });

    test('Cloud projects with the new parts are valid and send their reading', () => {
        ['cloud-motion', 'cloud-door', 'cloud-pump'].forEach(id => {
            const t = templateById(id);
            expect(t).not.toBeNull();
            expect(lockedPortParts(t.connections)).toEqual([]);
        });
        const motion = templateById('cloud-motion');
        expect(telemetryReadings(motion.connections, motion.program).map(r => r.key)).toEqual(['motionSeen']);
        const door = templateById('cloud-door');
        expect(door.program[0].children).toEqual([]);
        expect(door.program[0].elseChildren[0].type).toBe('cloud_alert');
    });

    test('every new project builds', () => {
        ['doorbell', 'motion-alarm', 'motion-lamp', 'hand-detector', 'hand-gate', 'door-alarm', 'night-light',
            'fire-alarm', 'flood-alarm', 'water-meter', 'plant-waterer', 'card-lock', 'button-lock'].forEach(id => {
            const t = templateById(id);
            expect(t).not.toBeNull();
            expect(generatePython(t.connections, t.program)).not.toContain('unknown block');
        });
    });
});
