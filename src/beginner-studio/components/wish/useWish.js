import {useCallback, useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {readBox} from '../../domain/autosave';
import {cables} from '../../domain/guide';
import {moduleById} from '../../domain/modules';
import {uid} from '../../domain/ids';
import {aiReady, buildWish} from '../../domain/wish/ask';

// Inside the board, not in the box.
const INSIDE = ['ble', 'cloud'];
const CLOUD = 'Next, click Cloud at the top. There you connect the board to your WiFi and your phone.';
const RELAY = 'Use the relay only for things with batteries, never for a wall socket.';

const joined = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** What the student has to know about the parts that are new, beside the AI's own sentence. */
const aboutParts = (connections, before, email) => {
    const old = (before || []).map(c => c.id);
    const fresh = connections.filter(c => old.indexOf(c.id) === -1);
    const box = readBox(email);
    const missing = fresh.map(c => c.moduleId)
        .filter((id, i, all) => box.length && INSIDE.indexOf(id) === -1 && box.indexOf(id) === -1 && all.indexOf(id) === i)
        .map(id => moduleById(id).name);
    const lines = [];
    if (before) {
        const plugs = cables(connections).filter(w => fresh.some(c => c.id === w.id)).map(w => `the ${w.name} into ${w.jack}`);
        const gone = cables(before).filter(w => !connections.some(c => c.id === w.id)).map(w => `the ${w.name}`);
        if (plugs.length) {
            lines.push(`Now plug ${joined(plugs)}.`);
        }
        if (gone.length) {
            lines.push(`You can unplug ${joined(gone)}.`);
        }
    }
    if (fresh.some(c => c.moduleId === 'cloud')) {
        lines.push(CLOUD);
    }
    if (missing.length) {
        lines.push(`You also need: ${joined(missing)}.`);
    }
    if (fresh.some(c => c.moduleId === 'relay')) {
        lines.push(RELAY);
    }
    return lines;
};

/** One line of the chat: {id, from: 'me' or 'ai', text, lines, program}; `program` is what this answer built. */
const line = (from, text, extra) => Object.assign({id: uid('chat'), from, text, lines: []}, extra);

/** The AI helper, asked for once: null until it is known, false without one, or {adult}. */
const useHelper = () => {
    const {helper, setHelper} = useStudio();
    useEffect(() => {
        let alive = true;
        if (helper === null) {
            aiReady().then(ready => alive && setHelper(ready));
        }
        return () => {
            alive = false;
        };
    }, [helper, setHelper]);
    return helper;
};

/**
 * The wish box of the start page: a new project from a wish.
 * @returns {{ai, locked, busy, no, close, ask, clear}} ai: does it answer? locked: only after "I am 18 or older"
 */
const useWish = () => {
    const {user, openBuilt} = useStudio();
    const email = user && user.email;
    const helper = useHelper();
    const ai = Boolean(helper && helper.adult);
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState({no: '', close: []});
    const alive = useRef(true);
    useEffect(() => () => {
        alive.current = false;
    }, []);

    const ask = useCallback(async text => {
        if (busy || !text.trim()) {
            return;
        }
        setBusy(true);
        setAnswer({no: '', close: []});
        const made = await buildWish(text, null, ai);
        // The student went on to something else meanwhile.
        if (!alive.current) {
            return;
        }
        setBusy(false);
        if (made.no) {
            setAnswer(made);
            return;
        }
        const say = `${made.note ? `${made.note} Studio built this by your words instead. ` : ''}${made.project.say || 'Try it out.'}`;
        const lines = aboutParts(made.project.connections, null, email);
        openBuilt(made.project, ai ?
            {chat: [line('me', text.trim()), line('ai', say, {lines})], chatOpen: true} :
            {wish: {say, lines}});
    }, [ai, busy, email, openBuilt]);

    const clear = useCallback(() => setAnswer({no: '', close: []}), []);
    return Object.assign({ai, locked: Boolean(helper && !helper.adult), busy, ask, clear}, answer);
};

/**
 * The chat beside the open project: change it, or ask about it.
 * @returns {{helper, busy, ask}} ask(text) puts the wish and what comes of it into the chat
 */
const useWishChat = () => {
    const {user, projectId, connections, program, chat, addChat, changeBuilt} = useStudio();
    const email = user && user.email;
    const helper = useHelper();
    const ai = Boolean(helper && helper.adult);
    const [busyWith, setBusyWith] = useState(null);

    const ask = useCallback(async text => {
        if (busyWith || !text.trim()) {
            return;
        }
        setBusyWith(projectId);
        addChat(projectId, line('me', text.trim()));
        const made = await buildWish(text, {connections, program}, ai, chat.map(({from, text: said}) => ({from, text: said})));
        setBusyWith(null);
        if (made.no) {
            addChat(projectId, line('ai', made.no));
            return;
        }
        const {project} = made;
        changeBuilt({projectId, connections, program}, project,
            line('ai', project.say || 'Done.', {lines: aboutParts(project.connections, connections, email), program: project.program}),
            line('ai', 'You changed the project while I was thinking, so I left it alone. Ask me again.'));
    }, [ai, busyWith, projectId, connections, program, chat, email, addChat, changeBuilt]);

    return {helper, busy: busyWith === projectId, ask};
};

export {aboutParts, useWish, useWishChat};
