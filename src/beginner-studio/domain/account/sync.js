import {isEmptyProject, newProjectId, putStored, removeStored, storedIds, storedProject} from '../autosave';
import isUntouched from '../untouched';

import {forAccount, fromAccount, hashOf} from './content';
import {linkOf, readLinks, setLink} from './links';

/**
 * Brings the projects of this browser and of the account together. The browser stays the first place everything is
 * saved, so Studio works without a connection; the account has the copy that other computers get.
 *
 * Nothing is lost: when a project changed on two computers, both versions stay. A project leaves this browser only
 * when the account says it was deleted and nothing was changed here since.
 */

const ROUNDS = 3;
const has = (o, key) => Object.prototype.hasOwnProperty.call(o, key);

/** A ready-made project just as it comes, or nothing at all: not worth a place in the account. */
const isNothingNew = data => {
    const {projectName, connections, program, cloud, activeTemplateId, ai} = forAccount(data);
    const project = {projectName, connections, program, cloud, activeTemplateId, ai};
    return isEmptyProject(project) || isUntouched(project);
};

/** Is there something in this project that the account does not have yet? */
const isWaiting = (email, id) => {
    const data = storedProject(email, id);
    const link = linkOf(email, id);
    if (!data || (!link && isNothingNew(data))) {
        return false;
    }
    return !link || link.hash !== hashOf(forAccount(data));
};

const waitingIds = email => storedIds(email).filter(id => isWaiting(email, id))
    .concat(Object.keys(readLinks(email)).filter(id => (linkOf(email, id) || {}).gone));

/**
 * @param {object} args
 * @param {string} args.email signed-in account (null for local dev)
 * @param {object} args.api see api.js
 * @param {Function} args.saveOpen writes the open project to the browser's storage now
 * @param {object} args.refused {id: hash} projects the account does not take; kept between calls
 * @param {boolean} args.closing only send what is waiting, at once: the page may be going away
 * @returns {Promise<object>} {replaced: ids with a newer version, removed: ids, problem: '' | too_big | too_many | full | no_room}
 */
const syncProjects = async ({email, api, saveOpen, refused, closing}) => {
    const out = {replaced: [], removed: [], problem: ''};
    let again = false;

    const mineOf = id => {
        const data = storedProject(email, id);
        return data ? {data, hash: hashOf(forAccount(data))} : null;
    };
    const load = async id => {
        const got = await api.read(id);
        if (!got) {
            return null;
        }
        const content = forAccount(got.project);
        return {rev: got.rev, at: got.at, content, hash: hashOf(content)};
    };

    /** Sends the version of this browser. */
    const send = async (id, base) => {
        const mine = mineOf(id);
        const link = linkOf(email, id);
        if (!mine || (!link && isNothingNew(mine.data))) {
            return;
        }
        if (refused[id] && refused[id].hash === mine.hash) {
            out.problem = refused[id].code;
            return;
        }
        setLink(email, id, Object.assign({}, link, {sent: mine.hash}));
        const said = await api.save(id, base, forAccount(mine.data), closing);
        if (said.rev) {
            // It may have been deleted here while the save was under way.
            const {gone} = linkOf(email, id) || {};
            setLink(email, id, Object.assign({rev: said.rev, hash: mine.hash}, gone && {gone}));
        } else if (said.code === 'changed') {
            again = true;
        } else {
            out.problem = said.code;
            if (said.code === 'too_big') {
                refused[id] = {hash: mine.hash, code: said.code};
            }
        }
    };

    /** Gets the version of the account, if this browser still has the one we decided about. */
    const fetchIn = async (id, expected) => {
        const found = await load(id);
        if (!found) {
            return;
        }
        // The open project may hold a change of the last half second.
        saveOpen();
        const mine = mineOf(id);
        if ((mine && mine.hash !== expected) || (linkOf(email, id) || {}).gone) {
            again = true;
            return;
        }
        if (!putStored(email, id, fromAccount(found.content, found.at, email, mine && mine.data))) {
            out.problem = 'no_room';
            return;
        }
        setLink(email, id, {rev: found.rev, hash: found.hash});
        out.replaced.push(id);
    };

    /** Changed here and on another computer: the other version gets a place of its own. */
    const keepBoth = async (id, found) => {
        const other = newProjectId();
        const projectName = `${found.content.projectName.slice(0, 60)} (other computer)`;
        if (!putStored(email, other, fromAccount(Object.assign({}, found.content, {projectName}), found.at, email, null))) {
            out.problem = 'no_room';
            return;
        }
        out.replaced.push(other);
        // From here on this browser's version is a change of that one.
        setLink(email, id, {rev: found.rev, hash: found.hash});
        await send(id, found.rev);
        await send(other, null);
    };

    const deletedHere = async (id, link, theirs) => {
        if (!theirs) {
            setLink(email, id, null);
            return;
        }
        let same = theirs.rev === link.rev;
        if (!same && link.sent) {
            const found = await load(id);
            same = Boolean(found) && found.hash === link.sent;
        }
        if (same && !(await api.remove(id, theirs.rev)).code) {
            setLink(email, id, null);
            return;
        }
        // It was changed on another computer since: better one project too many.
        setLink(email, id, null);
        await fetchIn(id);
    };

    const one = async (id, theirs, goneThere) => {
        const mine = mineOf(id);
        let link = linkOf(email, id);
        if (link && link.gone) {
            if (!mine) {
                await deletedHere(id, link, theirs);
                return;
            }
            // Another tab still had it open and went on with it.
            link = Object.assign({}, link);
            delete link.gone;
            setLink(email, id, link);
        }
        if (!theirs) {
            if (!mine) {
                setLink(email, id, null);
            } else if (goneThere && link && link.rev && link.hash === mine.hash) {
                removeStored(email, id);
                setLink(email, id, null);
                out.removed.push(id);
            } else {
                await send(id, null);
            }
            return;
        }
        if (!mine) {
            await fetchIn(id);
            return;
        }
        if (link && link.hash === mine.hash) {
            if (link.rev !== theirs.rev) {
                await fetchIn(id, mine.hash);
            }
            return;
        }
        if (link && link.rev === theirs.rev) {
            await send(id, theirs.rev);
            return;
        }
        const found = await load(id);
        if (!found) {
            again = true;
        } else if (found.hash === mine.hash) {
            setLink(email, id, {rev: found.rev, hash: found.hash});
        } else if (link && link.sent === found.hash) {
            // Our own save, whose answer never came.
            await send(id, found.rev);
        } else {
            await keepBoth(id, found);
        }
    };

    if (closing) {
        await Promise.all(storedIds(email).filter(id => isWaiting(email, id))
            .map(id => send(id, (linkOf(email, id) || {}).rev || null)));
        return Object.assign(out, {again});
    }
    for (let round = 0; round < ROUNDS; round++) {
        again = false;
        const {projects, gone} = await api.list();
        const theirs = {};
        projects.forEach(p => {
            theirs[p.id] = p;
        });
        const ids = Object.keys(theirs).concat(storedIds(email), Object.keys(readLinks(email)))
            .filter((id, i, all) => all.indexOf(id) === i);
        for (const id of ids) {
            await one(id, has(theirs, id) ? theirs[id] : null, gone.indexOf(id) !== -1);
        }
        if (!again) {
            break;
        }
    }
    return out;
};

export {isWaiting, syncProjects, waitingIds};
