import {accountOf} from '../browserStorage';

/** /api/projects: lib/projects/handler.mjs on the live website, tools/projects-dev-server.js on a developer's computer. */
const PATH = '/api/projects';
const TIMEOUT_MS = 20000;
// The browser sends no more than this for a page that is closing.
const KEEPALIVE_MAX = 60000;

/** code: off (this server keeps no projects), offline, signed_out, other_account */
const trouble = code => Object.assign(new Error(code), {code});

const createApi = email => {
    const call = async (method, query, body, closing) => {
        if (typeof fetch !== 'function') {
            throw trouble('off');
        }
        const text = body && JSON.stringify(body);
        const stop = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = setTimeout(() => stop && stop.abort(), TIMEOUT_MS);
        let res;
        let said;
        try {
            res = await fetch(`${PATH}${query}`, Object.assign({
                method,
                credentials: 'same-origin',
                headers: {'content-type': 'application/json', 'x-tinkerbit-account': encodeURIComponent(accountOf(email))}
            }, text && {body: text}, stop && {signal: stop.signal}, closing && (text || '').length < KEEPALIVE_MAX && {keepalive: true}));
            // nginx answers some things itself, with a page.
            said = await res.json().catch(() => null);
        } catch (err) {
            throw trouble('offline');
        } finally {
            clearTimeout(timer);
        }
        if (res.status === 401) {
            throw trouble('signed_out');
        }
        if (res.status === 403) {
            throw trouble('other_account');
        }
        if (res.status === 413) {
            return {code: 'too_big'};
        }
        if (!said) {
            throw trouble(res.status === 404 || res.ok ? 'off' : 'offline');
        }
        if (said.code === 'off') {
            throw trouble('off');
        }
        if (!res.ok && ['gone', 'changed', 'too_many', 'full'].indexOf(said.code) === -1) {
            throw trouble('offline');
        }
        return said;
    };
    return {
        /** {projects: [{id, rev, at}], gone: [id]} */
        list: () => call('GET', ''),
        /** {rev, at, project} or null */
        read: id => call('GET', `?id=${id}`).then(said => (said.project ? said : null)),
        /** {rev, at} or {code}. closing: the page may be gone before the answer comes. */
        save: (id, base, project, closing) => call('PUT', `?id=${id}`, {base, project}, closing),
        remove: (id, base) => call('DELETE', `?id=${id}&base=${base}`)
    };
};

export default createApi;
