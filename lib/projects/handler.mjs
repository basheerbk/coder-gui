/**
 * /api/projects: the signed-in person's Studio projects.
 *   GET                              {projects: [{id, rev, at}], gone: [id]}
 *   GET ?id=                         {rev, at, project}
 *   PUT ?id=  {base, project}        {rev, at} or {code}
 *   DELETE ?id=&base=               {ok} or {code}
 * Studio sends the account it saves for along (X-TinkerBit-Account): a tab that is still open after someone else
 * signed in must not put its projects into the other account.
 */
import {readJsonBody, sendJson} from '../waitlist/store.mjs';
import {createProjectStore, isProject, isProjectId, LIMITS} from './store.mjs';

const STATUS = {changed: 409, too_big: 413, too_many: 507, full: 507};
// {"base": "...", "project": ...}
const EXTRA = 200;

/**
 * @param {Function} userOf req -> {sub, email} or null
 * @param {Function} folderOf () -> where the projects are kept, or '' when nowhere
 */
export function createProjectsHandler ({userOf, folderOf, limits = LIMITS, now = Date.now}) {
    const stores = new Map();
    const storeIn = folder => {
        if (!stores.has(folder)) stores.set(folder, createProjectStore(folder, {limits, now}));
        return stores.get(folder);
    };
    let minute = 0;
    let changes = new Map();
    const tooFast = who => {
        const at = Math.floor(now() / 60000);
        if (at !== minute) {
            minute = at;
            changes = new Map();
        }
        changes.set(who, (changes.get(who) || 0) + 1);
        return changes.get(who) > limits.changesPerMinute;
    };

    return async (req, res) => {
        const {method} = req;
        if (!['GET', 'PUT', 'DELETE'].includes(method)) {
            res.setHeader('Allow', 'GET, PUT, DELETE');
            sendJson(res, 405, {code: 'failed'});
            return;
        }
        // Another website cannot send JSON here without asking first, and it is never told yes.
        if (method !== 'GET' && !/^application\/json\b/.test(req.headers['content-type'] || '')) {
            sendJson(res, 415, {code: 'failed'});
            return;
        }
        const user = await userOf(req);
        if (!user) {
            sendJson(res, 401, {code: 'signed_out'});
            return;
        }
        if (req.headers['x-tinkerbit-account'] !== encodeURIComponent(String(user.email).toLowerCase())) {
            sendJson(res, 403, {code: 'other_account'});
            return;
        }
        const folder = folderOf();
        if (!folder) {
            sendJson(res, 404, {code: 'off'});
            return;
        }
        const store = storeIn(folder);
        const {id} = req.query || {};
        if (method === 'GET' && typeof id === 'undefined') {
            sendJson(res, 200, await store.list(user));
            return;
        }
        if (!isProjectId(id)) {
            sendJson(res, 400, {code: 'failed'});
            return;
        }
        if (method === 'GET') {
            const found = await store.read(user, id);
            sendJson(res, found ? 200 : 404, found ?
                {rev: found.rev, at: found.at, project: JSON.parse(found.text)} : {code: 'gone'});
            return;
        }
        if (Number(req.headers['content-length']) > limits.bytes + EXTRA) {
            sendJson(res, 413, {code: 'too_big'});
            return;
        }
        if (tooFast(user.sub)) {
            sendJson(res, 429, {code: 'too_fast'});
            return;
        }
        // A body with DELETE does not get through everywhere.
        const {base, project} = method === 'PUT' ? await readJsonBody(req, limits.bytes + EXTRA) : req.query;
        if (method === 'PUT' ? !(base === null || typeof base === 'string') || !isProject(project) : typeof base !== 'string') {
            sendJson(res, 400, {code: 'failed'});
            return;
        }
        const done = method === 'PUT' ? await store.save(user, id, base, project) : await store.remove(user, id, base);
        sendJson(res, done.code ? STATUS[done.code] : 200, done);
    };
}
