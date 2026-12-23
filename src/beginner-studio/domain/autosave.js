/**
 * Keeps each signed-in person's current project in this browser so a refresh, a crash or
 * signing out never wipes their work. Namespaced per account like cloudSecrets; never
 * stores WiFi passwords or device keys (state.cloud only holds ids and names).
 */
import {cleanAi} from './ai/aiState';
import board from './board';
import {moveFromOlderBoard} from './olderBoard';

const PREFIX = 'tb_beginner_project';
// `ai` and `board` were added without a version bump: older Studio tabs ignore them instead of
// refusing the save.
const VERSION = 1;
// What the projects of the Maker ESP32 say, when they name a board at all.
const OLDER_BOARD = 'maker-esp32';

const accountOf = email => String(email || 'local').toLowerCase();
const keyFor = email => `${PREFIX}:${accountOf(email)}`;
// The last project of the older board as it was: moving it can leave parts out.
const olderKeyFor = email => `${PREFIX}_old:${accountOf(email)}`;

const storage = () => {
    try {
        return window.localStorage;
    } catch (err) {
        return null;
    }
};

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

const cleanConnections = list => (Array.isArray(list) ? list : []).filter(c =>
    isObject(c) && typeof c.id === 'string' && typeof c.moduleId === 'string' && typeof c.portId === 'string');

const cleanBlocks = list => (Array.isArray(list) ? list : [])
    .filter(b => isObject(b) && typeof b.uid === 'string' && typeof b.type === 'string')
    .map(b => Object.assign({}, b, {
        params: isObject(b.params) ? b.params : {},
        children: cleanBlocks(b.children),
        elseChildren: cleanBlocks(b.elseChildren)
    }));

const keepOlder = (s, email, saved) => {
    try {
        s.setItem(olderKeyFor(email), saved);
    } catch (err) {
        // Storage is full: the moved project is all there is.
    }
};

/**
 * The saved project for this account, or null when there is none, it is unreadable or it is for a
 * board this Studio does not know. A project of the older board comes back moved to this one, and a
 * copy of how it was stays in the browser.
 * @param {string} email signed-in account (null for local dev)
 * @returns {object|null} {projectName, connections, program, cloud, activeTemplateId, ai, moved}; moved is
 *   {removed: names of the parts that had no place} for a project that was moved now, with its parts
 *   not laid out yet, else null
 */
const loadProject = email => {
    const s = storage();
    if (!s) {
        return null;
    }
    try {
        const saved = s.getItem(keyFor(email));
        const data = JSON.parse(saved || 'null');
        if (!isObject(data) || data.v !== VERSION) {
            return null;
        }
        const older = typeof data.board === 'undefined' || data.board === OLDER_BOARD;
        if (!older && data.board !== board.id) {
            return null;
        }
        const cloud = isObject(data.cloud) && typeof data.cloud.deviceId === 'string' &&
            (!data.cloud.email || !email || String(data.cloud.email).toLowerCase() === String(email).toLowerCase()) ?
            data.cloud :
            null;
        const project = {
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
        if (!older || !project.connections.length) {
            return project;
        }
        keepOlder(s, email, saved);
        const {connections, program, removed} = moveFromOlderBoard(project);
        return Object.assign(project, {connections, program, activeTemplateId: null, moved: {removed}});
    } catch (err) {
        return null;
    }
};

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
        s.setItem(keyFor(email), JSON.stringify({
            v: VERSION,
            savedAt: Date.now(),
            board: board.id,
            projectName: state.projectName,
            connections: state.connections,
            program: state.program,
            cloud: state.cloud,
            activeTemplateId: state.activeTemplateId,
            ai: state.ai || null
        }));
        return true;
    } catch (err) {
        return false;
    }
};

const forgetProject = email => {
    const s = storage();
    if (!s) {
        return;
    }
    try {
        s.removeItem(keyFor(email));
        s.removeItem(olderKeyFor(email));
    } catch (err) {
        // nothing to clean up
    }
};

export {forgetProject, loadProject, saveProject};
