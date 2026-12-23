import {cloudUploadProblem} from '../../../src/beginner-studio/domain/cloud';
import {telemetryReadings, usedCloudControls} from '../../../src/beginner-studio/domain/cloudReadings';
import {
    forgetAll,
    maskSecrets,
    readLastDevice,
    readSecrets,
    readToken,
    readWifi,
    writeLastDevice,
    writeToken,
    writeWifi
} from '../../../src/beginner-studio/domain/cloudSecrets';
import {generatePython} from '../../../src/beginner-studio/domain/pycodegen';
import {CLOUD_SPECS, templateById} from '../../../src/beginner-studio/domain/templates';

const TOKEN = `tbd_${'B'.repeat(43)}`;

const memoryStorage = () => {
    const data = {};
    return {
        get length () {
            return Object.keys(data).length;
        },
        key: i => Object.keys(data)[i] || null,
        getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
        setItem: (k, v) => {
            data[k] = String(v);
        },
        removeItem: k => {
            delete data[k];
        }
    };
};

const installStorage = () => {
    const win = typeof window === 'undefined' ? (global.window = {}) : window;
    Object.defineProperty(win, 'localStorage', {value: memoryStorage(), configurable: true, writable: true});
    Object.defineProperty(win, 'sessionStorage', {value: memoryStorage(), configurable: true, writable: true});
};

describe('cloud templates', () => {
    // The others need parts that the board does not take yet.
    const shown = CLOUD_SPECS.map(spec => templateById(spec.id)).filter(Boolean);

    test('the ones with parts for the board are there, with Cloud in them', () => {
        expect(shown.map(tpl => tpl.id)).toEqual(['cloud-lamp', 'cloud-doorbell', 'cloud-parking', 'cloud-fan']);
        shown.forEach(tpl => {
            expect(tpl.cloud).toBe(true);
            expect(tpl.connections.some(c => c.moduleId === 'cloud' && c.portId === 'ONBOARD')).toBe(true);
        });
    });

    test('templates become Cloud programs with every block in them', () => {
        shown.forEach(tpl => {
            const code = generatePython(tpl.connections, tpl.program);
            expect(code).toContain('cloud.begin()');
            expect(code).not.toMatch(/unknown block|not on the board/);
        });
    });

    test('dashboard controls and readings are detected from the program', () => {
        const ifSwitch = n => ({
            uid: `if${n}`,
            type: 'if_then',
            params: {sensor: `cloudSwitch${n}`, op: 'is', value: 0},
            children: [],
            elseChildren: []
        });
        expect(usedCloudControls([4, 2, 1, 2].map(ifSwitch))).toEqual(['switch1', 'switch2', 'switch4']);
        expect(usedCloudControls(templateById('cloud-lamp').program)).toEqual(['switch1']);
        expect(usedCloudControls(templateById('cloud-fan').program)).toEqual(['slider1']);
        expect(usedCloudControls(templateById('cloud-doorbell').program)).toEqual([]);
        const parking = templateById('cloud-parking');
        expect(telemetryReadings(parking.connections, parking.program).map(r => r.key)).toEqual(['distance']);
        const garden = templateById('smart-garden');
        const withCloud = garden.connections.concat([{id: 'c', moduleId: 'cloud', portId: 'ONBOARD', pin: '-'}]);
        expect(telemetryReadings(withCloud, garden.program).map(r => r.key)).toEqual(['soilMoisture']);
    });

    test('doorbell sends an alert from the button', () => {
        const tpl = templateById('cloud-doorbell');
        const code = generatePython(tpl.connections, tpl.program);
        expect(code).toContain('cloud.alert("Someone is at the door!")');
    });
});

describe('cloud secrets storage', () => {
    beforeEach(installStorage);

    test('device keys are kept per account', () => {
        writeToken('a@school.org', 'd_abcdefgh23', TOKEN);
        expect(readToken('a@school.org', 'd_abcdefgh23')).toBe(TOKEN);
        expect(readToken('A@School.org', 'd_abcdefgh23')).toBe(TOKEN);
        expect(readToken('b@school.org', 'd_abcdefgh23')).toBeNull();
        expect(readToken('a@school.org', '')).toBeNull();
    });

    test('WiFi stays in the session unless remembered', () => {
        writeWifi('a@x', {ssid: 'Lab', password: 'secret123'}, false);
        expect(window.localStorage.length).toBe(0);
        expect(readWifi('a@x')).toEqual({ssid: 'Lab', password: 'secret123', remember: false});

        writeWifi('a@x', {ssid: 'Home', password: 'secret456'}, true);
        expect(window.sessionStorage.length).toBe(0);
        expect(readWifi('a@x')).toEqual({ssid: 'Home', password: 'secret456', remember: true});
        expect(readWifi('other@x')).toEqual({ssid: '', password: '', remember: false});
    });

    test('readSecrets feeds the upload gate', () => {
        const connections = [{id: 'c1', moduleId: 'cloud', portId: 'ONBOARD', pin: '-'}];
        const cloud = {deviceId: 'd_abcdefgh23', email: 'a@x'};
        expect(cloudUploadProblem(connections, cloud, readSecrets('a@x', cloud.deviceId))).toMatch(/device key/);
        writeToken('a@x', cloud.deviceId, TOKEN);
        expect(cloudUploadProblem(connections, cloud, readSecrets('a@x', cloud.deviceId))).toMatch(/WiFi/);
        writeWifi('a@x', {ssid: 'Lab', password: 'secret123'}, false);
        expect(cloudUploadProblem(connections, cloud, readSecrets('a@x', cloud.deviceId))).toBeNull();
    });

    test('forgetAll only clears the given account', () => {
        writeToken('a@x', 'd_abcdefgh23', TOKEN);
        writeWifi('a@x', {ssid: 'Lab', password: 'secret123'}, true);
        writeLastDevice('a@x', {deviceId: 'd_abcdefgh23', deviceName: 'Lamp', intervalSec: 10});
        writeToken('b@x', 'd_abcdefgh23', TOKEN);
        forgetAll('a@x');
        expect(readToken('a@x', 'd_abcdefgh23')).toBeNull();
        expect(readWifi('a@x').ssid).toBe('');
        expect(readLastDevice('a@x')).toBeNull();
        expect(readToken('b@x', 'd_abcdefgh23')).toBe(TOKEN);
    });

    test('storage failures do not throw', () => {
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get () {
                throw new Error('SecurityError');
            }
        });
        expect(writeToken('a@x', 'd_abcdefgh23', TOKEN)).toBe(false);
        expect(readToken('a@x', 'd_abcdefgh23')).toBeNull();
    });
});

describe('maskSecrets', () => {
    test('hides the WiFi password and the device key in the upload log, as text and as in /config.json', () => {
        const secrets = {token: TOKEN, password: 'pa"ss\\word'};
        const file = JSON.stringify({wifi_password: secrets.password, token: TOKEN});
        expect(maskSecrets(`${file}\nplain ${secrets.password}`, secrets))
            .toBe('{"wifi_password":"********","token":"********"}\nplain ********');
        expect(maskSecrets('nothing here', null)).toBe('nothing here');
    });
});
