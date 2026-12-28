/**
 * Keeps each signed-in person's projects in this browser so a refresh, a crash or signing out never
 * wipes their work. Namespaced per account like cloudSecrets; never stores WiFi passwords or device
 * keys (state.cloud only holds ids and names).
 *
 * Every project has a place of its own, so two open tabs with different projects never overwrite each
 * other; a tab that finds its project changed by another one goes on with a copy (apart). Until December 2026 there
 * was one project per account (FIRST): it is taken over as it is, and the old copy stays where it was.
 *
 * The account has a copy of them for other computers: account/sync.js.
 */
import {forgetLinks, markGone} from './account/links';
import {cleanAi} from './ai/aiState';
import board from './board';
import {accountOf, isObject, parse, put, storage} from './browserStorage';
import {moduleById} from './modules';
import {moveFromOlderBoard} from './olderBoard';
import {portById} from './ports';

const FIRST = 'tb_beginner_project';
const SAVED = 'tb_beginner_saved';
// {id: the project to open next, first: savedAt of the FIRST one that was taken over}
const LAST = 'tb_beginner_last';
// Ids of the parts the student ticked on the start page.
const BOX = 'tb_beginner_box';
// `ai` and `board` were added without a version bump: older Studio tabs ignore them instead of
// refusing the save.
const VERSION = 1;
// What the projects of the Maker ESP32 say, when they name a board at all.
const OLDER_BOARD = 'maker-esp32';
const FILE_APP = 'TinkerBit Studio';
const FILE_MAX = 5 * 1024 * 1024;

const firstKey = email => `${FIRST}:${accountOf(email)}`;
// The last project of the older board as it was: moving it can leave parts out.
const olderKey = email => `${FIRST}_old:${accountOf(email)}`;
const savedPrefix = email => `${SAVED}:${accountOf(email)}:`;
const savedKey = (email, id) => `${savedPrefix(email)}${id}`;
const lastKey = email => `${LAST}:${accountOf(email)}`;
const boxKey = email => `${BOX}:${accountOf(email)}`;

// When each project was saved last, as far as this tab knows.
const seen = {};

const newProjectId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Who wants to know that a project was saved or deleted here (hooks/useAccountProjects.js).
let watchers = [];
const watchProjects = watcher => {
    watchers = watchers.concat([watcher]);
    return () => {
        watchers = watchers.filter(w => w !== watcher);
    };
};
const tellWatchers = () => watchers.forEach(watcher => watcher());

const cleanConnections = list => (Array.isArray(list) ? list : []).filter(c =>
    isObject(c) && typeof c.id === 'string' && typeof c.moduleId === 'string' && typeof c.portId === 'string');

const cleanBlocks = list => (Array.isArray(list) ? list : [])
    .filter(b => isObject(b) && typeof b.uid === 'string' && typeof b.type === 'string')
    .map(b => Object.assign({}, b, {
        params: isObject(b.params) ? b.params : {},
        children: cleanBlocks(b.children),
        elseChildren: cleanBlocks(b.elseChildren)
    }));

/** Is it a project this Studio can open? */
const readable = data => Boolean(data) && data.v === VERSION &&
    (typeof data.board === 'undefined' || data.board === OLDER_BOARD || data.board === board.id);

/**
 * A stored project, ready for the studio state.
 * @param {string} email signed-in account
 * @param {string} text what was stored
 * @param {string} id its place
 * @returns {object|null} {projectId, projectName, connections, program, cloud, activeTemplateId, ai, moved};
 *   moved is {removed: names of the parts that had no place} for a project of the older board that was
 *   moved to this one now, with its parts not laid out yet, else null
 */
const toProject = (email, text, id) => {
    const data = parse(text);
    if (!readable(data)) {
        return null;
    }
    const cloud = isObject(data.cloud) && typeof data.cloud.deviceId === 'string' &&
        (!data.cloud.email || !email || String(data.cloud.email).toLowerCase() === String(email).toLowerCase()) ?
        data.cloud :
        null;
    const project = {
        projectId: id,
        projectName: typeof data.projectName === 'string' && data.projectName.trim() ?
            data.projectName.slice(0, 80) :
            'My Project',
        connections: cleanConnections(data.connections),
        program: cleanBlocks(data.program),
        cloud,
        activeTemplateId: typeof data.activeTemplateId === 'string' ? data.activeTemplateId : null,
        ai: cleanAi(data.ai),
        moved: null
    };
    if (data.board === board.id || !project.connections.length) {
        return project;
    }
    const s = storage();
    if (s) {
        // When storage is full, the moved project is all there is.
        put(s, olderKey(email), text);
    }
    const {connections, program, removed} = moveFromOlderBoard(project);
    return Object.assign(project, {connections, program, activeTemplateId: null, moved: {removed}});
};

/** Gives the one project of before December 2026 its own place. Returns its id, or null when there is none new. */
const takeOverFirst = (s, email, last) => {
    const text = s.getItem(firstKey(email));
    const data = parse(text);
    if (!readable(data)) {
        return null;
    }
    const savedAt = Number(data.savedAt) || 0;
    if (last && last.first === savedAt) {
        return null;
    }
    const id = `first${savedAt.toString(36)}`;
    if (!put(s, savedKey(email, id), text)) {
        // No room for two copies: move it.
        s.removeItem(firstKey(email));
        if (!put(s, savedKey(email, id), text)) {
            put(s, firstKey(email), text);
            return null;
        }
    }
    put(s, lastKey(email), JSON.stringify({id, first: savedAt}));
    return id;
};

const savedAtOf = (s, key) => {
    const data = parse(s.getItem(key));
    return data ? data.savedAt : null;
};

const setLast = (s, email, id) => {
    const last = parse(s.getItem(lastKey(email))) || {};
    if (last.id !== id) {
        put(s, lastKey(email), JSON.stringify(Object.assign(last, {id})));
    }
};

/**
 * One of the account's projects; it is also the one that opens next time.
 * @param {string} email signed-in account (null for local dev)
 * @param {string} id its place (listProjects)
 * @returns {object|null} see toProject
 */
const openProject = (email, id) => {
    const s = storage();
    if (!s) {
        return null;
    }
    try {
        const project = toProject(email, s.getItem(savedKey(email, id)), id);
        if (project) {
            seen[savedKey(email, id)] = savedAtOf(s, savedKey(email, id));
            setLast(s, email, id);
        }
        return project;
    } catch (err) {
        return null;
    }
};

/** The project this account had open last, or null when there is none or it is unreadable. */
const loadProject = email => {
    const s = storage();
    if (!s) {
        return null;
    }
    try {
        const last = parse(s.getItem(lastKey(email)));
        const id = takeOverFirst(s, email, last) || (last && last.id);
        return (id && openProject(email, id)) || null;
    } catch (err) {
        return null;
    }
};

const isEmptyProject = state => !(state.connections || []).length && !(state.program || []).length &&
    !state.ai && !state.cloud;

/**
 * @param {string} email signed-in account
 * @param {object} state studio state
 * @returns {boolean} false when the browser refused (private mode, storage full)
 */
const saveProject = (email, state) => {
    const s = storage();
    if (!s) {
        return false;
    }
    try {
        const id = state.projectId || 'first';
        const key = savedKey(email, id);
        // A project nobody started is not worth a place in the list.
        if (isEmptyProject(state) && !s.getItem(key)) {
            return true;
        }
        const savedAt = Date.now();
        s.setItem(key, JSON.stringify({
            v: VERSION,
            savedAt,
            board: board.id,
            projectName: state.projectName,
            connections: state.connections,
            program: state.program,
            cloud: state.cloud,
            activeTemplateId: state.activeTemplateId,
            ai: state.ai || null
        }));
        seen[key] = savedAt;
        setLast(s, email, id);
        tellWatchers();
        return true;
    } catch (err) {
        return false;
    }
};

/**
 * Another tab saved this project after this one opened it: from now on this tab has a copy of its own,
 * so the work of both stays.
 * @param {string} email signed-in account
 * @param {object} state studio state
 * @returns {object|null} the changes to the state, or null when nobody else saved it
 */
const apart = (email, state) => {
    const s = storage();
    const key = savedKey(email, state.projectId);
    if (!s || !Object.prototype.hasOwnProperty.call(seen, key)) {
        return null;
    }
    try {
        const savedAt = savedAtOf(s, key);
        return savedAt === null || savedAt === seen[key] ?
            null :
            {projectId: newProjectId(), projectName: `${String(state.projectName).slice(0, 70)} (copy)`};
    } catch (err) {
        return null;
    }
};

const keysOf = s => {
    const keys = [];
    for (let i = 0; i < (Number(s.length) || 0); i++) {
        keys.push(s.key(i));
    }
    return keys;
};

/** The account's projects, last used first: [{id, name, savedAt, parts: module ids, blocks}]. */
const listProjects = email => {
    const s = storage();
    if (!s) {
        return [];
    }
    try {
        const prefix = savedPrefix(email);
        return keysOf(s).filter(key => String(key).indexOf(prefix) === 0)
            .map(key => {
                const data = parse(s.getItem(key));
                if (!readable(data)) {
                    return null;
                }
                const parts = cleanConnections(data.connections).map(c => c.moduleId);
                return {
                    id: key.slice(prefix.length),
                    name: String(data.projectName || '').trim().slice(0, 80) || 'My Project',
                    savedAt: Number(data.savedAt) || 0,
                    parts: parts.filter((p, i) => parts.indexOf(p) === i),
                    blocks: cleanBlocks(data.program).length
                };
            })
            .filter(Boolean)
            .sort((a, b) => b.savedAt - a.savedAt);
    } catch (err) {
        return [];
    }
};

/** The places of the account's projects that this Studio can read. */
const storedIds = email => {
    const s = storage();
    if (!s) {
        return [];
    }
    const prefix = savedPrefix(email);
    return keysOf(s).filter(key => String(key).indexOf(prefix) === 0 && readable(parse(s.getItem(key))))
        .map(key => key.slice(prefix.length));
};

/** A project as it is stored, or null. */
const storedProject = (email, id) => {
    const s = storage();
    const data = s && parse(s.getItem(savedKey(email, id)));
    return readable(data) ? data : null;
};

/** Stores what came from the account. False when the browser has no room. */
const putStored = (email, id, data) => {
    const s = storage();
    return Boolean(s) && put(s, savedKey(email, id), JSON.stringify(data));
};

const removeStored = (email, id) => {
    const s = storage();
    if (s) {
        s.removeItem(savedKey(email, id));
    }
};

const deleteProject = (email, id) => {
    removeStored(email, id);
    markGone(email, id);
    tellWatchers();
};

/** Removes everything of this account's projects from the browser. */
const forgetProject = email => {
    const s = storage();
    if (!s) {
        return;
    }
    try {
        keysOf(s).filter(key => String(key).indexOf(savedPrefix(email)) === 0)
            .forEach(key => s.removeItem(key));
        [firstKey, olderKey, lastKey, boxKey].forEach(key => s.removeItem(key(email)));
        // Only this computer forgets them; the account keeps its copies.
        forgetLinks(email);
    } catch (err) {
        // nothing to clean up
    }
};

/**
 * A project as a file to keep or to hand to someone else. Without its Cloud board, which belongs to the account.
 * @param {object} state studio state
 * @returns {{name: string, text: string}} file name and contents
 */
const projectFile = state => ({
    name: `${String(state.projectName || '').replace(/[\\/:*?"<>|.]+/g, ' ').trim().slice(0, 60) || 'My Project'}.tinkerbit`,
    text: JSON.stringify({
        app: FILE_APP,
        v: VERSION,
        board: board.id,
        projectName: state.projectName,
        connections: state.connections,
        program: state.program,
        ai: state.ai || null
    }, null, 1)
});

const SPOTS = ['offsetX', 'offsetY', 'bendX', 'bendY'];

/** A connection from a file: only what Studio knows, and numbers where numbers belong. */
const cleanPlug = c => {
    const port = portById(c.portId);
    if (!port || !moduleById(c.moduleId)) {
        return null;
    }
    const plug = {id: c.id, moduleId: c.moduleId, portId: port.id, pin: port.pin};
    if (Number.isInteger(c.n) && c.n > 1) {
        plug.n = c.n;
    }
    SPOTS.forEach(key => {
        plug[key] = Number.isFinite(c[key]) ? c[key] : null;
    });
    return plug;
};

/**
 * @param {string} text contents of a project file
 * @returns {{project: object}|{problem: string}} the project with a new id, or why it cannot be opened
 */
const readProjectFile = text => {
    const wrong = {problem: 'This is not a TinkerBit project file. Its name should end in .tinkerbit'};
    if (typeof text !== 'string' || text.length > FILE_MAX) {
        return wrong;
    }
    const data = parse(text);
    if (!data || data.app !== FILE_APP) {
        return wrong;
    }
    if (data.v !== VERSION || data.board !== board.id) {
        return {problem: 'This project was made with a different version of Studio, so it cannot be opened here.'};
    }
    const project = toProject(null, text, newProjectId());
    return {
        project: Object.assign(project, {
            connections: project.connections.map(cleanPlug).filter(Boolean),
            cloud: null,
            activeTemplateId: null
        })
    };
};

/** The parts the student has, as ticked on the start page. */
const readBox = email => {
    try {
        const list = JSON.parse(storage().getItem(boxKey(email)) || '[]');
        return Array.isArray(list) ? list.filter(id => moduleById(id)) : [];
    } catch (err) {
        return [];
    }
};

const writeBox = (email, ids) => {
    const s = storage();
    if (s) {
        put(s, boxKey(email), JSON.stringify(ids));
    }
};

export {
    apart,
    deleteProject,
    forgetProject,
    isEmptyProject,
    listProjects,
    loadProject,
    newProjectId,
    openProject,
    projectFile,
    putStored,
    readBox,
    readProjectFile,
    removeStored,
    saveProject,
    storedIds,
    storedProject,
    watchProjects,
    writeBox
};
