import React, {useState} from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {aiSignature, sensorInputs} from '../../../src/beginner-studio/domain/ai/aiKinds';
import {loadProject, saveProject} from '../../../src/beginner-studio/domain/autosave';
import {blockMeta} from '../../../src/beginner-studio/domain/blockMeta';
import {keyTitles} from '../../../src/beginner-studio/domain/cloudPanel';
import {telemetryReadings} from '../../../src/beginner-studio/domain/cloudReadings';
import {buildSensorOptions, ifParamsFor} from '../../../src/beginner-studio/domain/condition';
import {MODULES} from '../../../src/beginner-studio/domain/modules';
import {canRepeat, nextCopyNo, partName} from '../../../src/beginner-studio/domain/partCopies';
import {boardHasPart} from '../../../src/beginner-studio/domain/ports';
import {generatePython, generatePythonRecorder} from '../../../src/beginner-studio/domain/pycodegen';
import useStudioActions from '../../../src/beginner-studio/hooks/useStudioActions';

jest.mock('../../../src/beginner-studio/domain/sound', () => ({
    playConnect: () => {},
    playDisconnect: () => {},
    playTick: () => {}
}));

const conn = (id, moduleId, portId, pin, n) => Object.assign({id, moduleId, portId, pin}, n ? {n} : {});
const ifDry = (sensor, children) => ({uid: `if-${sensor}`, type: 'if_then', params: {sensor, op: '<', value: 40}, children, elseChildren: []});
const set = (uid, cid, on) => ({uid, type: 'set_on', cid, params: {on}, children: [], elseChildren: []});

const TWO_BEDS = [
    conn('s1', 'soil', 'A1', '1'),
    conn('s2', 'soil', 'A2', '2', 2),
    conn('r1', 'relay', 'D1', '17'),
    conn('r2', 'relay', 'D2', '14', 2)
];
const TWO_DHT = [conn('d1', 'dht', 'D1', '17'), conn('d2', 'dht', 'D2', '14', 2)];

describe('which parts can repeat', () => {
    test('parts for the D and A jacks; not I2C, motors, radios or the board\'s own light and button', () => {
        const ids = MODULES.filter(mod => boardHasPart(mod) && canRepeat(mod)).map(m => m.id).sort();
        expect(ids).toEqual(['buzzer', 'dht', 'flame', 'ir', 'ldr', 'mq2', 'relay', 'servo', 'soil', 'ultra']);
    });

    test('copies take the lowest free number and keep it', () => {
        const [first, second] = TWO_BEDS.slice(2);
        expect(nextCopyNo([], 'relay')).toBe(1);
        expect(nextCopyNo(TWO_BEDS, 'relay')).toBe(3);
        expect(nextCopyNo([second], 'relay')).toBe(1);
        expect(partName(first, TWO_BEDS)).toBe('Relay Module 1');
        expect(partName(second, TWO_BEDS)).toBe('Relay Module 2');
        // Relay 1 unplugged: Relay 2 keeps its name, a lone first copy has no number.
        expect(partName(second, [second])).toBe('Relay Module 2');
        expect(partName(first, [first])).toBe('Relay Module');
    });
});

describe('two of the same part in a program', () => {
    test('each soil sensor gets its own reading, If option and starter params', () => {
        const options = buildSensorOptions(TWO_BEDS);
        expect(options.map(o => [o.id, o.label, o.cid])).toEqual([
            ['soilMoisture', 'Soil moisture 1', 's1'],
            ['soilMoisture2', 'Soil moisture 2', 's2']
        ]);
        expect(ifParamsFor(options[1])).toEqual({sensor: 'soilMoisture2', op: '<', value: 40});
    });

    test('on/off sensors keep their phrase', () => {
        const options = buildSensorOptions([conn('i1', 'ir', 'D1', '17'), conn('i2', 'ir', 'D2', '14', 2)]);
        expect(options.map(o => [o.id, o.label, o.phrase])).toEqual([
            ['obstacleNear', 'Obstacle sensor 1', 'sees something'],
            ['obstacleNear2', 'Obstacle sensor 2', 'sees something']
        ]);
        expect(ifParamsFor(options[1])).toEqual({sensor: 'obstacleNear2', op: 'is', value: 0});
    });

    test('the program reads both sensors into separate variables and drives each relay', () => {
        const program = [ifDry('soilMoisture', [set('a', 'r1', true)]), ifDry('soilMoisture2', [set('b', 'r2', true)])];
        const code = generatePython(TWO_BEDS, program);
        ['soil = tinkerbit.Soil("A1")', 'soil2 = tinkerbit.Soil("A2")', 'relay = tinkerbit.Relay("D1")',
            'relay2 = tinkerbit.Relay("D2")'].forEach(line => expect(code).toContain(`${line}\n`));
        expect(code).toContain('soilMoisture = 0\nsoilMoisture2 = 0\n');
        expect(code).toContain('_raw = soil.raw()');
        expect(code).toContain('_raw = soil2.raw()');
        expect(code).toContain('    if soilMoisture < 40:\n        relay.on()\n');
        expect(code).toContain('    if soilMoisture2 < 40:\n        relay2.on()\n');
        expect(code).toContain('print("Soil moisture 2=" + ');
        expect(code).toContain('print("Relay Module 2: ON")');
    });

    test('two DHT11s keep their own readings', () => {
        const options = buildSensorOptions(TWO_DHT);
        expect(options.map(o => [o.id, o.label])).toEqual([
            ['temperature', 'Temperature 1'],
            ['humidity', 'Humidity 1'],
            ['temperature2', 'Temperature 2'],
            ['humidity2', 'Humidity 2']
        ]);
        const program = [{uid: 'i', type: 'if_then', params: {sensor: 'humidity2', op: '>', value: 70}, children: [], elseChildren: []}];
        const code = generatePython(TWO_DHT, program);
        expect(code).toContain('humidity2 = 0.0');
        expect(code).toContain('_h = dht2.humidity()');
        expect(code).toContain('humidity2 = _h');
        expect(code).toContain('if humidity2 > 70:');
        // Only the DHT the program uses is read.
        expect(code).not.toContain('dht.humidity()');
    });

    test('blocks name their copy and can be pointed at the other one', () => {
        const meta = blockMeta(set('a', 'r2', true), TWO_BEDS);
        expect(meta.partName).toBe('relay 2');
        expect(meta.copies).toEqual([
            {value: 'r1', label: 'relay 1'},
            {value: 'r2', label: 'relay 2'}
        ]);
        expect(blockMeta(set('a', 'r1', true), [TWO_BEDS[2]]).copies).toBeNull();
    });

    test('Cloud sends each copy as its own reading with its own title', () => {
        const wires = TWO_DHT.concat([conn('c', 'cloud', 'ONBOARD', '-')]);
        const program = [{uid: 'i', type: 'if_then', params: {sensor: 'temperature', op: '>', value: 30}, children: [], elseChildren: []},
            {uid: 'j', type: 'if_then', params: {sensor: 'temperature2', op: '>', value: 30}, children: [], elseChildren: []}];
        expect(telemetryReadings(wires, program).map(r => r.key)).toEqual(['temperature', 'humidity', 'temperature2', 'humidity2']);
        const title = keyTitles(wires, null);
        expect(title('temperature2')).toBe('DHT11 Temp & Humid 2');
        expect(title('humidity2')).toBe('DHT11 Temp & Humid 2 humidity');
    });

    test('Edge AI learns from both copies', () => {
        const inputs = sensorInputs(TWO_DHT);
        expect(inputs.map(i => [i.name, i.label])).toEqual([
            ['humidity', 'DHT11 Temp & Humid 1 humidity'],
            ['humidity2', 'DHT11 Temp & Humid 2 humidity'],
            ['temperature', 'DHT11 Temp & Humid 1'],
            ['temperature2', 'DHT11 Temp & Humid 2']
        ]);
        const code = generatePythonRecorder('sensors', TWO_DHT);
        expect(code).toContain(`tbai.record(tbai.Sensors(_ai_read, 4), "${aiSignature('sensors', TWO_DHT)}")`);
        ['dht.temperature()', 'dht.humidity()', 'dht2.temperature()', 'dht2.humidity()'].forEach(read => {
            expect(code).toContain(read);
        });
    });

    test('autosave keeps the copy numbers', () => {
        const data = {};
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            writable: true,
            value: {
                getItem: k => (k in data ? data[k] : null),
                setItem: (k, v) => {
                    data[k] = String(v);
                },
                removeItem: k => {
                    delete data[k];
                }
            }
        });
        expect(saveProject(null, {projectName: 'Two beds', connections: TWO_BEDS, program: []})).toBe(true);
        expect(loadProject(null).connections.map(c => c.n)).toEqual([undefined, 2, undefined, 2]);
    });
});

describe('plugging in a second copy', () => {
    let root;
    let api;
    const Harness = () => {
        const [state, setState] = useState({connections: [], program: [], selectedModule: null});
        api = {state, actions: useStudioActions(state, setState)};
        return null;
    };
    const plug = (moduleId, portId) => {
        act(() => api.actions.selectModule(moduleId));
        act(() => api.actions.connectToPort(portId));
    };

    beforeEach(() => {
        jest.useFakeTimers();
        root = document.createElement('div');
        act(() => {
            ReactDOM.render(<Harness />, root);
        });
    });

    afterEach(() => {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        jest.useRealTimers();
    });

    test('a second sensor becomes number 2 with its own If block', () => {
        plug('ir', 'D1');
        plug('ir', 'D2');
        const [first, second] = api.state.connections;
        expect(first.n).toBeUndefined();
        expect(second.n).toBe(2);
        expect(api.state.wireHint).toBe('IR Obstacle Sensor 2 added. It has its own blocks and reading.');
        expect(api.state.program.map(b => b.params.sensor)).toEqual(['obstacleNear', 'obstacleNear2']);
    });

    test('unplugging number 1 keeps number 2, and the next one reuses number 1', () => {
        plug('ir', 'D1');
        plug('ir', 'D2');
        act(() => api.actions.disconnect(api.state.connections[0].id));
        expect(api.state.program.map(b => b.params.sensor)).toEqual(['obstacleNear', 'obstacleNear2']);
        plug('ir', 'D3');
        expect(api.state.connections.map(c => c.n || 1)).toEqual([2, 1]);
    });

    test('I2C parts still stay one each, though there are two jacks', () => {
        plug('mpu6050', 'I2C1');
        act(() => api.actions.selectModule('mpu6050'));
        act(() => api.actions.connectToPort('I2C2'));
        expect(api.state.connections).toHaveLength(1);
        expect(api.state.wireHint).toBe('MPU6050 Motion is already on the board');
    });

    test('a block can be moved to the other relay', () => {
        plug('relay', 'D1');
        plug('relay', 'D2');
        const block = api.state.program[0];
        act(() => api.actions.setBlockPart(block.uid, api.state.connections[1].id));
        expect(api.state.program[0].cid).toBe(api.state.connections[1].id);
    });
});
