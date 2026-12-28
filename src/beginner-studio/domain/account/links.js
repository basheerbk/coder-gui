import {accountOf, isObject, parse, put, storage} from '../browserStorage';

/**
 * What this browser knows about the account's copy of each project:
 *   {id: {rev, hash, sent, gone}}
 *   rev   the account's version that this browser had last
 *   hash  what that version says (content.js); the project here differs from it: there is work to save
 *   sent  hash of a save whose answer may never have come
 *   gone  deleted here, and the account does not know it yet
 */
const LINKS = 'tb_beginner_account';
const keyOf = email => `${LINKS}:${accountOf(email)}`;

const readLinks = email => {
    const s = storage();
    try {
        return (s && parse(s.getItem(keyOf(email)))) || {};
    } catch (err) {
        return {};
    }
};

const linkOf = (email, id) => {
    const links = readLinks(email);
    return Object.prototype.hasOwnProperty.call(links, id) && isObject(links[id]) ? links[id] : null;
};

/** @param {object|null} link null forgets it */
const setLink = (email, id, link) => {
    const s = storage();
    if (!s) {
        return;
    }
    // Read again each time: another tab writes here too.
    const links = readLinks(email);
    if (link) {
        links[id] = link;
    } else {
        delete links[id];
    }
    put(s, keyOf(email), JSON.stringify(links));
};

/** The student deleted it. The account hears about it with the next sync. */
const markGone = (email, id) => {
    const link = linkOf(email, id);
    if (link) {
        setLink(email, id, Object.assign({}, link, {gone: true}));
    }
};

const forgetLinks = email => {
    const s = storage();
    if (s) {
        s.removeItem(keyOf(email));
    }
};

export {forgetLinks, linkOf, markGone, readLinks, setLink};
