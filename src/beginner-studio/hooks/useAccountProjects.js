import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import createApi from '../domain/account/api';
import {syncProjects, waitingIds} from '../domain/account/sync';
import {accountOf} from '../domain/browserStorage';
import {openProject, watchProjects} from '../domain/autosave';

// After the last change ...
const QUIET_MS = 4000;
// ... but someone who never stops is not left waiting.
const LONGEST_MS = 20000;
const RETRY_MS = 30000;
// Coming back to the tab: was something changed on another computer?
const LOOK_AGAIN_MS = 60000;

const WHAT_IS_OPEN = ['projectName', 'connections', 'program', 'cloud', 'activeTemplateId', 'ai', 'moved'];

/** Two tabs of one account take turns, where the browser can do that. */
const inTurn = (email, job) => (window.navigator && window.navigator.locks ?
    window.navigator.locks.request(`tb_account:${accountOf(email)}`, job) :
    job());

/**
 * Keeps the projects in the account up to date, without anybody having to think of it.
 * @param {object} state studio state
 * @param {Function} setState studio setState
 * @param {string} email signed-in account (null for local dev)
 * @param {Function} saveNow from useAutosave
 * @returns {object} account: {status, problem, version}; syncAccount; sendToAccount and leaveAccount, for signing out.
 *   status: checking | saved | offline | signed_out | other_account | off (this server keeps no projects)
 */
const useAccountProjects = (state, setState, email, saveNow) => {
    const [account, setAccount] = useState(() => ({status: typeof fetch === 'function' ? 'checking' : 'off', problem: '', version: 0}));
    const latest = useRef(state);
    latest.current = state;
    const save = useRef(saveNow);
    save.current = saveNow;
    const work = useRef(null);
    if (!work.current) {
        work.current = {api: createApi(email), refused: {}, alive: true, status: account.status, running: null, again: false, timer: null, dirtySince: 0, lastAt: 0};
    }

    /** The open project was changed on another computer, and not here. */
    const showNewer = useCallback(ids => {
        const id = latest.current.projectId;
        if (ids.indexOf(id) === -1 || latest.current.aiBusy) {
            return;
        }
        const newer = openProject(email, id);
        if (newer) {
            const change = {};
            WHAT_IS_OPEN.forEach(key => {
                change[key] = newer[key];
            });
            setState(prev => (prev.projectId === id ? Object.assign({}, prev, change, {selectedModule: null, addTarget: null}) : prev));
        }
    }, [email, setState]);

    const syncAccount = useCallback(() => {
        const w = work.current;
        clearTimeout(w.timer);
        w.timer = null;
        if (w.status === 'off' || !w.alive) {
            return Promise.resolve();
        }
        if (w.running) {
            w.again = true;
            return w.running;
        }
        w.dirtySince = 0;
        const saveOpen = () => {
            if (!w.alive) {
                // Signed out: nothing may come back into this browser.
                throw Object.assign(new Error('stopped'), {code: 'offline'});
            }
            save.current();
        };
        w.running = inTurn(email, () => syncProjects({email, api: w.api, refused: w.refused, saveOpen}))
            .then(out => Object.assign({status: 'saved'}, out), err => {
                if (!err.code) {
                    // eslint-disable-next-line no-console
                    console.error(err);
                }
                return {status: err.code || 'offline', problem: '', replaced: [], removed: []};
            })
            .then(({status, problem, replaced, removed}) => {
                w.running = null;
                w.lastAt = Date.now();
                w.status = status;
                if (!w.alive) {
                    return null;
                }
                showNewer(replaced);
                setAccount(prev => {
                    const news = replaced.length + removed.length > 0 || latest.current.showMyProjects;
                    return prev.status === status && prev.problem === problem && !news ?
                        prev :
                        {status, problem, version: prev.version + 1};
                });
                if (status === 'offline') {
                    w.timer = setTimeout(syncAccount, RETRY_MS);
                }
                if (w.again) {
                    w.again = false;
                    return status === 'saved' ? syncAccount() : null;
                }
                return null;
            });
        return w.running;
    }, [email, showNewer]);

    useEffect(() => {
        const w = work.current;
        w.alive = true;
        const stopWatching = watchProjects(() => {
            const now = Date.now();
            w.dirtySince = w.dirtySince || now;
            clearTimeout(w.timer);
            w.timer = setTimeout(syncAccount, Math.max(0, Math.min(QUIET_MS, w.dirtySince + LONGEST_MS - now)));
        });
        const onVisible = () => {
            if (document.visibilityState === 'hidden') {
                save.current();
                if (w.status === 'saved' && !w.running && waitingIds(email).length) {
                    // Without waiting for a turn: the page may be closing. Whatever does not arrive goes next time.
                    syncProjects({email, api: w.api, refused: w.refused, saveOpen: () => {}, closing: true}).catch(() => {});
                }
            } else if (Date.now() - w.lastAt > LOOK_AGAIN_MS) {
                syncAccount();
            }
        };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('online', syncAccount);
        syncAccount();
        return () => {
            w.alive = false;
            clearTimeout(w.timer);
            stopWatching();
            document.removeEventListener('visibilitychange', onVisible);
            window.removeEventListener('online', syncAccount);
        };
    }, [email, syncAccount]);

    /**
     * Sends what is waiting, before the student signs out.
     * @returns {Promise<string[]>|null} the projects that are only here afterwards; null when there is no account to send to
     */
    const sendToAccount = useCallback(() => {
        save.current();
        if (work.current.status === 'off') {
            return null;
        }
        const waiting = () => waitingIds(email);
        return waiting().length || work.current.running ? syncAccount().then(waiting) : Promise.resolve([]);
    }, [email, syncAccount]);

    /** This page is done with the account. */
    const leaveAccount = useCallback(() => {
        work.current.alive = false;
        clearTimeout(work.current.timer);
    }, []);

    return useMemo(() => ({account, syncAccount, sendToAccount, leaveAccount}), [account, syncAccount, sendToAccount, leaveAccount]);
};

export default useAccountProjects;
