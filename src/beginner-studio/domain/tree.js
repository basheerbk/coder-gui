import {uid} from './ids';

const createBlock = (type, extras = {}) => ({
    uid: uid('blk'),
    type,
    cid: extras.cid == null ? null : extras.cid,
    params: extras.params ? Object.assign({}, extras.params) : {},
    children: extras.children ? extras.children.slice() : [],
    elseChildren: extras.elseChildren ? extras.elseChildren.slice() : []
});

const mapTree = (blocks, mapper) => (blocks || []).map(block => {
    const next = mapper(block);
    return Object.assign({}, next, {
        children: mapTree(next.children || [], mapper),
        elseChildren: mapTree(next.elseChildren || [], mapper)
    });
});

const filterTree = (blocks, predicate) => (blocks || []).reduce((acc, block) => {
    if (!predicate(block)) {
        return acc;
    }
    acc.push(Object.assign({}, block, {
        children: filterTree(block.children || [], predicate),
        elseChildren: filterTree(block.elseChildren || [], predicate)
    }));
    return acc;
}, []);

const deleteBlockById = (blocks, blockId) => filterTree(blocks, b => b.uid !== blockId);

const deleteBlocksByCid = (blocks, cid) => filterTree(blocks, b => b.cid !== cid);

const updateBlockParams = (blocks, blockId, params) => mapTree(blocks, block => {
    if (block.uid !== blockId) {
        return block;
    }
    return Object.assign({}, block, {
        params: Object.assign({}, block.params, params)
    });
});

const setBlockCid = (blocks, blockId, cid) => mapTree(blocks, block => (
    block.uid === blockId ? Object.assign({}, block, {cid}) : block
));

const laneName = branch => (branch === 'else' ? 'elseChildren' : 'children');

const putBefore = (list, block, beforeId) => {
    const at = (list || []).findIndex(b => b.uid === beforeId);
    return at === -1 ? (list || []).concat([block]) : list.slice(0, at).concat([block], list.slice(at));
};

/**
 * Puts a block in a lane, in front of another block or at the end.
 * @param {Array} blocks the program
 * @param {object} newBlock the block to put in
 * @param {?object} spot {parentId, branch, beforeId}: no parentId is the program itself, no beforeId is the end
 * @returns {Array} the new program
 */
const insertBlock = (blocks, newBlock, spot) => {
    const {parentId, branch, beforeId} = spot || {};
    if (!parentId) {
        return putBefore(blocks, newBlock, beforeId);
    }
    const lane = laneName(branch);
    let placed = false;
    const next = mapTree(blocks, block => {
        if (block.uid !== parentId) {
            return block;
        }
        placed = true;
        return Object.assign({}, block, {[lane]: putBefore(block[lane], newBlock, beforeId)});
    });
    // The target was deleted (e.g. with its parent): never drop the new block.
    return placed ? next : next.concat([newBlock]);
};

/** Where a block is: {block, parentId, branch, list, index}, or null. */
const placeOf = (blocks, blockId, parentId = null, branch = 'children') => {
    const list = blocks || [];
    const index = list.findIndex(b => b.uid === blockId);
    if (index !== -1) {
        return {block: list[index], parentId, branch, list, index};
    }
    return list.reduce((found, b) => found ||
        placeOf(b.children, blockId, b.uid, 'children') ||
        placeOf(b.elseChildren, blockId, b.uid, 'else'), null);
};

/** Moves a block with everything inside it. The same array comes back when nothing changes. */
const moveBlock = (blocks, blockId, spot) => {
    const from = placeOf(blocks, blockId);
    const {parentId = null, branch = 'children', beforeId = null} = spot || {};
    // Never inside itself.
    if (!from || beforeId === blockId || (parentId && placeOf([from.block], parentId))) {
        return blocks;
    }
    const after = from.list[from.index + 1];
    if (from.parentId === parentId && from.branch === branch && (after ? after.uid : null) === beforeId) {
        return blocks;
    }
    return insertBlock(deleteBlockById(blocks, blockId), from.block, {parentId, branch, beforeId});
};

/** One place up or down. The first or last block of a lane moves out of it. */
const stepBlock = (blocks, blockId, up) => {
    const from = placeOf(blocks, blockId);
    if (!from) {
        return blocks;
    }
    const uidAt = (place, index) => (place.list[index] ? place.list[index].uid : null);
    if (up ? from.index > 0 : from.index < from.list.length - 1) {
        const beforeId = uidAt(from, up ? from.index - 1 : from.index + 2);
        return moveBlock(blocks, blockId, {parentId: from.parentId, branch: from.branch, beforeId});
    }
    if (!from.parentId) {
        return blocks;
    }
    const outer = placeOf(blocks, from.parentId);
    return moveBlock(blocks, blockId, {
        parentId: outer.parentId,
        branch: outer.branch,
        beforeId: up ? from.parentId : uidAt(outer, outer.index + 1)
    });
};

export {
    createBlock,
    mapTree,
    filterTree,
    deleteBlockById,
    deleteBlocksByCid,
    updateBlockParams,
    setBlockCid,
    insertBlock,
    placeOf,
    moveBlock,
    stepBlock
};
