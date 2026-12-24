import {useCallback, useEffect, useMemo, useRef} from 'react';

import {apart, forgetProject, saveProject} from '../domain/autosave';

const DELAY_MS = 500;

// What a project consists of. A change of anything else (theme, open panels) saves nothing.
const FIELDS = ['projectId', 'connections', 'program', 'projectName', 'cloud', 'activeTemplateId', 'ai'];
const same = (a, b) => FIELDS.every(key => a[key] === b[key]);

/**
 * Saves the project shortly after each change and when the tab closes.
 * @param {object} state studio state
 * @param {Function} setState studio setState
 * @param {string} email signed-in account (null for local dev)
 * @returns {{saveNow: Function, forgetLocalProject: Function}} saveNow answers false when the browser refused
 */
const useAutosave = (state, setState, email) => {
    const enabled = useRef(true);
    const latest = useRef(state);
    // The state as it is in the browser's storage. A tab without changes writes nothing, so closing an old
    // one never takes back what was done in another.
    const stored = useRef(state);
    latest.current = state;

    const saveNow = useCallback(() => {
        if (!enabled.current) {
            return false;
        }
        const now = latest.current;
        if (same(now, stored.current)) {
            return true;
        }
        const own = apart(email, now);
        const mine = own ? Object.assign({}, now, own) : now;
        const saved = saveProject(email, mine);
        // The page says so for as long as the work is only on the screen.
        if (Boolean(now.notSaved) === saved) {
            setState(prev => Object.assign({}, prev, {notSaved: !saved}));
        }
        if (!saved) {
            return false;
        }
        stored.current = mine;
        if (own) {
            latest.current = mine;
            setState(prev => Object.assign({}, prev, own));
        }
        return true;
    }, [email, setState]);

    useEffect(() => {
        const timer = setTimeout(saveNow, DELAY_MS);
        return () => clearTimeout(timer);
    }, FIELDS.map(key => state[key]).concat([saveNow]));

    useEffect(() => {
        window.addEventListener('pagehide', saveNow);
        return () => window.removeEventListener('pagehide', saveNow);
    }, [saveNow]);

    /** Remove this account's saved projects and stop saving (shared computer sign-out). */
    const forgetLocalProject = useCallback(() => {
        enabled.current = false;
        forgetProject(email);
    }, [email]);

    return useMemo(() => ({saveNow, forgetLocalProject}), [saveNow, forgetLocalProject]);
};

export default useAutosave;
