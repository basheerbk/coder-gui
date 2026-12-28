/** Reading and writing this browser's storage without ever throwing: private mode, full, or none at all. */

const accountOf = email => String(email || 'local').toLowerCase();

const storage = () => {
    try {
        return window.localStorage;
    } catch (err) {
        return null;
    }
};

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** The object in a stored text, or null. */
const parse = text => {
    try {
        const data = JSON.parse(text || 'null');
        return isObject(data) ? data : null;
    } catch (err) {
        return null;
    }
};

const put = (s, key, text) => {
    try {
        s.setItem(key, text);
        return true;
    } catch (err) {
        return false;
    }
};

export {accountOf, isObject, parse, put, storage};
