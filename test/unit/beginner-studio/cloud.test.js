import {
    cloudAddProblem,
    cloudUploadProblem,
    validateWifi
} from '../../../src/beginner-studio/domain/cloud';
import {buildSensorOptions, defaultIfParams} from '../../../src/beginner-studio/domain/condition';
import {portById} from '../../../src/beginner-studio/domain/ports';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';

const TOKEN = `tbd_${'A'.repeat(43)}`;
const CLOUD = {deviceId: 'd_abcdefgh23', intervalSec: 10};
const conn = (id, moduleId, portId) => ({id, moduleId, portId, pin: portById(portId).pin});

const cloudConn = conn('c_cloud', 'cloud', 'ONBOARD');
const ultraConn = conn('c_ultra', 'ultra', 'D1');
const ledConn = conn('c_led', 'led', 'USR');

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

describe('adding Cloud', () => {
    test('every part can stay, also in A1 and A2; only Bluetooth has to go first', () => {
        expect(cloudAddProblem([ledConn, ultraConn, conn('c1', 'soil', 'A1'), conn('c2', 'mq2', 'A2')])).toBeNull();
        expect(cloudAddProblem([ledConn, conn('c1', 'ble', 'ONBOARD')])).toMatch(/Bluetooth/);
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
        expect(cloudUploadProblem(wired.concat([conn('c2', 'ble', 'ONBOARD')]), CLOUD, secrets)).toMatch(/Remove Bluetooth/);
        expect(cloudUploadProblem(wired, CLOUD, secrets)).toBeNull();
        expect(cloudUploadProblem(wired.concat([conn('c2', 'soil', 'A2')]), CLOUD, secrets)).toBeNull();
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
