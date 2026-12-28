/**
 * The Studio projects of each account, as files on our own server:
 *   <folder>/<account>/index.json        {v, mail, projects: {id: {rev, at, size}}, gone: {id: at}}
 *   <folder>/<account>/<id>.<rev>.json   one project
 * <account> and mail are codes made from the Google account number and the email address, so the files do not
 * say whose they are. The index is what counts: a project file it does not name is a leftover.
 *
 * Every save gets a new rev. A computer says which one its work is based on, so two computers never
 * overwrite each other; Studio then keeps both versions (src/beginner-studio/domain/account/sync.js).
 */
import {createHash, randomBytes} from 'node:crypto';
import * as fs from 'node:fs/promises';
import {join} from 'node:path';

export const LIMITS = {
    projects: 200,
    bytes: 512 * 1024,
    accountBytes: 20 * 1024 * 1024,
    changesPerMinute: 60,
    // Other services live on this disk.
    freeDiskBytes: 1024 * 1024 * 1024
};
const MAX_GONE = 500;
const VERSION = 1;

const code = text => createHash('sha256').update(String(text)).digest('hex').slice(0, 40);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export const isProjectId = id => typeof id === 'string' && /^[a-z0-9]{1,40}$/.test(id);

const without = (thing, names) => Object.fromEntries(Object.entries(thing).filter(([name]) => !names.includes(name)));

/**
 * What we keep of a project. Studio leaves the rest out already (forAccount in domain/account/content.js);
 * this makes sure: no WiFi, no keys, nothing the camera learned.
 */
export const keep = project => {
    const {v, board, projectName, connections, program, cloud, activeTemplateId, ai} = project;
    return {
        v,
        board,
        projectName,
        connections,
        program,
        cloud: isObject(cloud) ? without(cloud, ['email', 'ssid', 'password', 'token', 'key']) : null,
        activeTemplateId: activeTemplateId || null,
        ai: isObject(ai) && ai.kind === 'camera' ? Object.assign({}, ai, {samples: [], sig: null}) : ai || null
    };
};

export const isProject = p => isObject(p) && p.v === VERSION && typeof p.projectName === 'string' &&
    Array.isArray(p.connections) && Array.isArray(p.program);

const writeSafely = async (path, text) => {
    const draft = `${path}.${randomBytes(4).toString('hex')}.tmp`;
    try {
        const file = await fs.open(draft, 'w', 0o600);
        try {
            await file.writeFile(text);
            await file.sync();
        } finally {
            await file.close();
        }
        await fs.rename(draft, path);
    } catch (err) {
        await fs.rm(draft, {force: true});
        throw err;
    }
};

/**
 * @param {string} folder where the accounts are; it is made with the first project
 * @returns {object} list, read, save, remove. "who" is {sub, email}.
 */
export function createProjectStore (folder, {now = Date.now, limits = LIMITS} = {}) {
    // One change after the other within an account.
    const turns = new Map();
    const inTurn = (dir, job) => {
        const turn = (turns.get(dir) || Promise.resolve()).then(job);
        const over = turn.then(() => {}, () => {}).then(() => {
            if (turns.get(dir) === over) turns.delete(dir);
        });
        turns.set(dir, over);
        return turn;
    };

    const dirOf = who => join(folder, code(who.sub));
    // A broken index stops here with an error, so it is never replaced by an empty one.
    const readIndex = async dir => {
        let text;
        try {
            text = await fs.readFile(join(dir, 'index.json'), 'utf8');
        } catch (err) {
            if (err.code === 'ENOENT') return {v: VERSION, projects: {}, gone: {}};
            throw err;
        }
        return JSON.parse(text);
    };
    const find = (index, id) => (Object.hasOwn(index.projects, id) ? index.projects[id] : null);
    const writeIndex = (dir, who, index) => writeSafely(join(dir, 'index.json'), JSON.stringify(Object.assign({}, index, {mail: code(String(who.email).toLowerCase())})));
    const fileOf = (dir, id, rev) => join(dir, `${id}.${rev}.json`);

    const diskIsFull = async () => {
        if (!fs.statfs) return false;
        const {bavail, bsize} = await fs.statfs(folder);
        return bavail * bsize < limits.freeDiskBytes;
    };

    return {
        list: who => inTurn(dirOf(who), async () => {
            const {projects, gone} = await readIndex(dirOf(who));
            return {
                projects: Object.entries(projects).map(([id, {rev, at}]) => ({id, rev, at})),
                gone: Object.keys(gone)
            };
        }),

        /** @returns {{rev, at, text}|null} the project as JSON text */
        read: (who, id) => inTurn(dirOf(who), async () => {
            const found = find(await readIndex(dirOf(who)), id);
            if (!found) return null;
            return {rev: found.rev, at: found.at, text: await fs.readFile(fileOf(dirOf(who), id, found.rev), 'utf8')};
        }),

        /**
         * @param {object} who the account
         * @param {string} id of the project
         * @param {string|null} base the rev this work started from, null for a new project
         * @param {object} project see keep
         * @returns {{rev, at}|{code}} code: too_big, changed (the account has another rev), too_many, full
         */
        save: async (who, id, base, project) => {
            const dir = dirOf(who);
            const text = JSON.stringify(keep(project));
            const size = Buffer.byteLength(text);
            if (size > limits.bytes) return {code: 'too_big'};
            return inTurn(dir, async () => {
                const index = await readIndex(dir);
                const old = find(index, id);
                if ((old ? old.rev : null) !== base) return {code: 'changed'};
                const all = Object.values(index.projects);
                if (!old && all.length >= limits.projects) return {code: 'too_many'};
                const used = all.reduce((sum, p) => sum + p.size, 0) - (old ? old.size : 0);
                if (used + size > limits.accountBytes) return {code: 'full'};
                await fs.mkdir(dir, {recursive: true, mode: 0o700});
                if (await diskIsFull()) return {code: 'full'};
                const at = now();
                const rev = `${at.toString(36)}${randomBytes(3).toString('hex')}`;
                await writeSafely(fileOf(dir, id, rev), text);
                index.projects[id] = {rev, at, size};
                delete index.gone[id];
                await writeIndex(dir, who, index);
                if (old) await fs.rm(fileOf(dir, id, old.rev), {force: true});
                return {rev, at};
            });
        },

        /** @returns {{ok: true}|{code: 'changed'}} */
        remove: (who, id, base) => inTurn(dirOf(who), async () => {
            const dir = dirOf(who);
            const index = await readIndex(dir);
            const old = find(index, id);
            if (!old) return {ok: true};
            if (old.rev !== base) return {code: 'changed'};
            delete index.projects[id];
            // The other computers of this account take it away too.
            index.gone = Object.fromEntries(Object.entries(index.gone).sort((a, b) => b[1] - a[1])
                .slice(0, MAX_GONE - 1)
                .concat([[id, now()]]));
            await writeIndex(dir, who, index);
            await fs.rm(fileOf(dir, id, old.rev), {force: true});
            return {ok: true};
        })
    };
}
