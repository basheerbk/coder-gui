import {moduleById} from './modules';
import {partName} from './partCopies';
import {isPortCompatible, pickPortForModule, portById} from './ports';
import {deleteBlocksByCid} from './tree';

/**
 * Projects saved before Studio was for the TinkerBit ESP32-S3 are for the Maker ESP32, which had
 * other jacks. A part stays in a jack of the same name when it fits there, and otherwise moves to
 * one that takes it. Parts with no place on this board are left out, with their blocks, like when a
 * student unplugs them.
 * @param {object} project {connections, program} of the older board
 * @returns {{connections: Array, program: Array, removed: Array<string>}} the project on this board
 *   (its parts not laid out yet), and the names of the parts that had no place
 */
const moveFromOlderBoard = ({connections, program}) => {
    const jacks = {};
    const used = {};
    const place = (conn, port) => {
        jacks[conn.id] = port;
        used[port.id] = true;
    };
    connections.forEach(conn => {
        const port = portById(conn.portId);
        if (port && !used[port.id] && isPortCompatible(port, moduleById(conn.moduleId))) {
            place(conn, port);
        }
    });
    connections.filter(conn => !jacks[conn.id]).forEach(conn => {
        const mod = moduleById(conn.moduleId);
        const port = mod && portById(pickPortForModule(mod, used));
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
        removed: removed.map(conn => partName(conn, connections)).filter(Boolean)
    };
};

export {moveFromOlderBoard};
