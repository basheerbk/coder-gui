import {DEFAULT_BOARD, canOpenBoard} from './boards';
import {hasCloud} from './cloud';
import {moduleById} from './modules';
import {isPortCompatible, pickPortForModule, portById} from './ports';
import {deleteBlocksByCid} from './tree';

/** Changing which board a project is for. */

const STORAGE_KEY = 'tb.beginner.board';

// The board chosen last on this computer, for projects that start here: a classroom has one kind of kit.
const lastBoard = () => {
    try {
        const id = window.localStorage.getItem(STORAGE_KEY);
        return canOpenBoard(id) ? id : DEFAULT_BOARD.id;
    } catch (err) {
        return DEFAULT_BOARD.id;
    }
};

const rememberBoard = id => {
    try {
        window.localStorage.setItem(STORAGE_KEY, id);
    } catch (err) {
        // Private mode: new projects start on the default board.
    }
};

/**
 * What a project becomes on another board. A part stays in a jack of the same name when it fits
 * there, and otherwise moves to one that takes it. Parts with no place there are left out, with
 * their blocks, like when a student unplugs them.
 * @param {object} project {connections, program}
 * @param {object} board where it goes (domain/boards)
 * @returns {{connections: Array, program: Array, removed: Array}} the project on that board (its
 *   parts not laid out yet), and the parts that had no place
 */
const moveToBoard = ({connections, program}, board) => {
    const cloudOn = hasCloud(connections);
    const jacks = {};
    const used = {};
    const place = (conn, port) => {
        jacks[conn.id] = port;
        used[port.id] = true;
    };
    connections.forEach(conn => {
        const port = portById(conn.portId, board);
        if (port && !used[port.id] && isPortCompatible(port, moduleById(conn.moduleId), used, cloudOn, board)) {
            place(conn, port);
        }
    });
    connections.filter(conn => !jacks[conn.id]).forEach(conn => {
        const mod = moduleById(conn.moduleId);
        const port = mod && portById(pickPortForModule(mod, used, cloudOn, board), board);
        if (port) {
            place(conn, port);
        }
    });
    const removed = connections.filter(conn => !jacks[conn.id]);
    return {
        connections: connections.filter(conn => jacks[conn.id]).map(conn => Object.assign({}, conn, {
            portId: jacks[conn.id].id,
            pin: jacks[conn.id].pin,
            offsetX: 0,
            offsetY: 0,
            bendX: null,
            bendY: null
        })),
        program: removed.reduce((blocks, conn) => deleteBlocksByCid(blocks, conn.id), program),
        removed
    };
};

export {lastBoard, moveToBoard, rememberBoard};
