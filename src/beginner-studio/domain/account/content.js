import {isObject} from '../browserStorage';

/**
 * What of a project goes to the account, and how it comes back. These stay in this browser:
 *   - the WiFi name and the email address (the WiFi password and the board's key are never in a project)
 *   - what the camera learned: the privacy page promises that
 */

const isCamera = ai => isObject(ai) && ai.kind === 'camera';

const forAccount = data => {
    const cloud = isObject(data.cloud) ? Object.assign({}, data.cloud) : null;
    if (cloud) {
        delete cloud.email;
        delete cloud.ssid;
    }
    return {
        v: data.v,
        board: data.board,
        projectName: String(data.projectName || 'My Project'),
        connections: data.connections || [],
        program: data.program || [],
        cloud,
        activeTemplateId: data.activeTemplateId || null,
        ai: isCamera(data.ai) ? Object.assign({}, data.ai, {samples: [], sig: null}) : data.ai || null
    };
};

/** The camera's examples of this browser, for the things that are still in the project. */
const withOwnExamples = (ai, own) => {
    if (!isCamera(ai) || !isCamera(own) || (own.look || 'any') !== (ai.look || 'any')) {
        return ai;
    }
    const ids = (ai.things || []).map(t => t.id);
    const samples = (own.samples || []).filter(s => ids.indexOf(s.thing) !== -1);
    return Object.assign({}, ai, {samples, sig: samples.length ? own.sig : null});
};

/**
 * @param {object} content from the account
 * @param {number} savedAt when it was saved
 * @param {string} email signed-in account
 * @param {object|null} own the version this browser had, for what the account does not keep
 * @returns {object} what autosave stores
 */
const fromAccount = (content, savedAt, email, own) => {
    const data = Object.assign({}, content, {savedAt});
    if (isObject(content.cloud)) {
        const same = own && isObject(own.cloud) && own.cloud.deviceId === content.cloud.deviceId;
        data.cloud = Object.assign({}, content.cloud, email ? {email} : null, same ? {ssid: own.cloud.ssid} : null);
    }
    data.ai = withOwnExamples(content.ai, own && own.ai);
    return data;
};

/** A short code for what a project says: the same code, the same project. */
const hashOf = content => {
    const text = JSON.stringify(content);
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        a = Math.imul(a ^ c, 2654435761);
        b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return `${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}-${text.length.toString(36)}`;
};

export {forAccount, fromAccount, hashOf};
