import {
    cloudAddProblem,
    cloudUploadProblem,
    validateWifi
} from '../../../src/beginner-studio/domain/cloud';
import {buildSensorOptions, defaultIfParams} from '../../../src/beginner-studio/domain/condition';
import {moduleById} from '../../../src/beginner-studio/domain/modules';
import {
    compatibilityHint,
    fitsWithCloud,
    isPortCompatible,
    pickPortForModule,
    portById,
    portUiState,
    usedPortMap
} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';

const TOKEN = `tbd_${'A'.repeat(43)}`;
const CLOUD = {deviceId: 'd_abcdefgh23', intervalSec: 10};
const conn = (id, moduleId, portId) => ({id, moduleId, portId, pin: (portById(portId) || {}).pin});

const cloudConn = conn('c_cloud', 'cloud', 'ONBOARD');
const ultraConn = conn('c_ultra', 'ultra', 'D5');
const ledConn = conn('c_led', 'led', 'D13');

const program = [
    {uid: 'b1', type: 'read_distance', cid: 'c_ultra', params: {}},
    {
        uid: 'b2',
        type: 'if_then',
        params: {sensor: 'cloudSwitch1', op: 'is', value: 0},
        children: [{uid: 'b3', type: 'set_on', cid: 'c_led', params: {on: true}}],
        elseChildren: [{uid: 'b4', type: 'set_on', cid: 'c_led', params: {on: false}}]
    },
    {uid: 'b5', type: 'cloud_alert', cid: 'c_cloud', params: {text: 'Too "close" \\ now?'}}
];

describe('validateWifi', () => {
    test('length limits are in bytes', () => {
        expect(validateWifi({ssid: '', password: ''}).ok).toBe(false);
        expect(validateWifi({ssid: 'x'.repeat(33)}).ok).toBe(false);
        expect(validateWifi({ssid: 'é'.repeat(17)}).ok).toBe(false);
        expect(validateWifi({ssid: 'Lab', password: 'short'}).ok).toBe(false);
        expect(validateWifi({ssid: 'Lab', password: 'p'.repeat(64)}).ok).toBe(false);
        expect(validateWifi({ssid: 'Lab', password: ''}).ok).toBe(true);
        expect(validateWifi({ssid: 'Lab', password: 'password1'}).ok).toBe(true);
    });
});

describe('A1–A4 lock while Cloud is wired', () => {
    const soil = moduleById('soil');
    const led = moduleById('led');
    const dht = moduleById('dht');

    test('locked jacks reject every part and explain why', () => {
        expect(isPortCompatible(portById('A1'), soil, {}, false)).toBe(true);
        expect(isPortCompatible(portById('A1'), soil, {}, true)).toBe(false);
        expect(isPortCompatible(portById('A2'), led, {}, true)).toBe(false);
        expect(compatibilityHint(portById('A3'), led, true)).toMatch(/A1–A4 are off while Cloud is on/);
    });

    test('auto-wiring skips A1–A4 and analog-only parts have nowhere to go', () => {
        expect(pickPortForModule(dht, {}, false)).toBe('A1');
        expect(pickPortForModule(dht, {}, true)).toBe('D13');
        expect(pickPortForModule(soil, {}, true)).toBeFalsy();
        expect(fitsWithCloud(soil)).toBe(false);
        ['pot', 'mq2', 'mic'].forEach(id => expect(fitsWithCloud(moduleById(id))).toBe(false));
        expect(fitsWithCloud(led)).toBe(true);
    });

    test('jack UI state marks locked jacks', () => {
        const used = usedPortMap([cloudConn]);
        const state = portUiState(portById('A4'), used, null);
        expect(state.cloudLocked).toBe(true);
        expect(state.dimmed).toBe(true);
        expect(portUiState(portById('D13'), used, null).cloudLocked).toBe(false);
        expect(portUiState(portById('A4'), usedPortMap([]), null).cloudLocked).toBe(false);
    });

    test('adding Cloud is refused while A1–A4 or BLE are in use', () => {
        expect(cloudAddProblem([conn('c1', 'soil', 'A1')])).toMatch(/Unplug Capacitive Soil Moisture from A1 first/);
        expect(cloudAddProblem([conn('c1', 'ble', 'ONBOARD')])).toMatch(/Bluetooth/);
        expect(cloudAddProblem([ledConn, ultraConn])).toBeNull();
    });
});

describe('upload gating', () => {
    const wired = [cloudConn, ledConn];
    const secrets = {ssid: 'Lab', password: 'password1', token: TOKEN};

    test('blocks until device, key and WiFi are ready', () => {
        expect(cloudUploadProblem([ledConn], null, null)).toBeNull();
        expect(cloudUploadProblem(wired, null, secrets)).toMatch(/pick or create a device/);
        expect(cloudUploadProblem(wired, CLOUD, {ssid: 'Lab', token: 'nope'})).toMatch(/device key/);
        expect(cloudUploadProblem(wired, CLOUD, {ssid: '', token: TOKEN})).toMatch(/WiFi name/);
        expect(cloudUploadProblem(wired.concat([conn('c2', 'pot', 'A2')]), CLOUD, secrets)).toMatch(/Unplug Potentiometer/);
        expect(cloudUploadProblem(wired, CLOUD, secrets)).toBeNull();
    });
});

describe('dashboard controls in the If picker', () => {
    test('switches and sliders appear only with Cloud wired', () => {
        expect(buildSensorOptions([ledConn]).some(o => o.id === 'cloudSwitch1')).toBe(false);
        const options = buildSensorOptions([cloudConn, ledConn]);
        expect(options.find(o => o.id === 'cloudSwitch4').boolean).toBe(true);
        expect(options.find(o => o.id === 'cloudSlider2').boolean).toBe(false);
        expect(defaultIfParams([cloudConn])).toEqual({sensor: 'cloudSwitch1', op: 'is', value: 0});
    });
});

describe('Cloud in the program', () => {
    const connections = [cloudConn, ultraConn, ledConn];

    test('starts Cloud, follows the dashboard switch, sends the alert and the reading', () => {
        const code = generatePython(connections, program);
        expect(code).toContain('cloud.begin()');
        expect(code).toContain('if cloud.switch(1):');
        expect(code).toContain('cloud.alert("Too \\"close\\" \\\\ now?")');
        expect(code).toContain('cloud.set("distance", distance if distance >= 0 else None)');
    });

    test('a reading the program never measures is not sent', () => {
        expect(generatePython(connections, program.slice(1))).not.toContain('cloud.set(');
    });

    test('a program without Cloud does not load it', () => {
        const code = generatePython([ledConn], [{uid: 'x', type: 'set_on', cid: 'c_led', params: {on: true}}]);
        expect(code).toContain('led.on()');
        expect(code).not.toContain('cloud');
    });
});
