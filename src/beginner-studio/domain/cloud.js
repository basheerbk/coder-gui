import {moduleById} from './modules';

const CLOUD_DEFAULTS = {
    host: 'api.tinkerbit.io',
    mqttsPort: 8883,
    wssPath: '/mqtt',
    intervalSec: 10,
    minIntervalSec: 5
};

const DEVICE_ID_RE = /^d_[a-z2-9]{10}$/;
const DEVICE_TOKEN_RE = /^tbd_[A-Za-z0-9_-]{43}$/;

const CLOUD_SWITCHES = [1, 2, 3, 4].map(n => ({id: `cloudSwitch${n}`, key: `switch${n}`, label: `Dashboard switch ${n}`, boolean: true}));
const CLOUD_SLIDERS = [1, 2].map(n => ({id: `cloudSlider${n}`, key: `slider${n}`, label: `Dashboard slider ${n} (0–100)`, boolean: false, defaultValue: 50}));
const CLOUD_CONTROL_OPTIONS = CLOUD_SWITCHES.concat(CLOUD_SLIDERS);

const isCloudModuleId = id => {
    const mod = moduleById(id);
    return Boolean(mod && mod.id === 'cloud');
};

const hasCloud = connections => (connections || []).some(c => isCloudModuleId(c.moduleId));
const hasBle = connections => (connections || []).some(c => {
    const mod = moduleById(c.moduleId);
    return Boolean(mod && mod.id === 'ble');
});

/** Why Cloud cannot be added right now, or null. */
const cloudAddProblem = connections => (hasBle(connections) ?
    'Cloud and Bluetooth (BLE) cannot run together — remove Bluetooth first' :
    null);

// How long a text is in UTF-8, which is what WiFi counts.
const byteCount = text => unescape(encodeURIComponent(text)).length;

const validateWifi = ({ssid, password} = {}) => {
    const errors = {};
    const name = typeof ssid === 'string' ? ssid : '';
    const pass = typeof password === 'string' ? password : '';
    const nameBytes = byteCount(name);
    const passBytes = byteCount(pass);
    if (!name.trim()) {
        errors.ssid = 'Type the WiFi name';
    } else if (nameBytes > 32) {
        errors.ssid = 'WiFi names are at most 32 characters';
    }
    if (pass && (passBytes < 8 || passBytes > 63)) {
        errors.password = 'WiFi passwords are 8–63 characters (leave empty for an open network)';
    }
    return {ok: Object.keys(errors).length === 0, errors};
};

const clampInterval = (value, min = CLOUD_DEFAULTS.minIntervalSec) => {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) {
        return CLOUD_DEFAULTS.intervalSec;
    }
    return Math.max(min, Math.min(3600, n));
};

/**
 * Everything that must be true before a Cloud program can be uploaded.
 * Returns a kid-readable message, or null when ready.
 */
const cloudUploadProblem = (connections, cloud, secrets) => {
    if (!hasCloud(connections)) {
        return null;
    }
    if (hasBle(connections)) {
        return 'Remove Bluetooth (BLE): it cannot run together with Cloud';
    }
    if (!cloud || !cloud.deviceId) {
        return 'Set up Cloud first: pick or create a device';
    }
    if (!DEVICE_ID_RE.test(cloud.deviceId)) {
        return 'This Cloud device id looks wrong — pick the device again';
    }
    if (!secrets || !DEVICE_TOKEN_RE.test(secrets.token || '')) {
        return 'This computer does not have the device key — open Cloud setup to get a new one';
    }
    const wifi = validateWifi(secrets);
    if (!wifi.ok) {
        return wifi.errors.ssid || wifi.errors.password;
    }
    return null;
};

export {
    CLOUD_CONTROL_OPTIONS,
    CLOUD_DEFAULTS,
    CLOUD_SLIDERS,
    CLOUD_SWITCHES,
    DEVICE_ID_RE,
    DEVICE_TOKEN_RE,
    clampInterval,
    cloudAddProblem,
    cloudUploadProblem,
    hasBle,
    hasCloud,
    validateWifi
};
