import {useCallback, useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {readBox} from '../../domain/autosave';
import {aiReady, buildWish} from '../../domain/wish/ask';
import {moduleById} from '../../domain/modules';

/** What the student should know about what was built, beside the AI's own sentence. */
const toldAbout = ({project, by, note}, email) => {
    const ids = project.connections.map(c => c.moduleId);
    const box = readBox(email);
    return {
        say: project.say,
        by,
        note: note || '',
        missing: box.length ? ids.filter((id, i) => id !== 'ble' && box.indexOf(id) === -1 && ids.indexOf(id) === i).map(id => moduleById(id).name) : [],
        relay: ids.indexOf('relay') !== -1
    };
};

/**
 * @param {boolean} change change the open project instead of building a new one
 * @returns {{ai, busy, no, close, ask, clear}} ai is null until it is known; ask(text) resolves to true when it was built
 */
const useWish = change => {
    const {user, projectId, connections, program, openBuilt, changeBuilt} = useStudio();
    const email = user && user.email;
    const [ai, setAi] = useState(null);
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState({no: '', close: []});
    const alive = useRef(true);

    useEffect(() => {
        alive.current = true;
        aiReady().then(ready => alive.current && setAi(ready));
        return () => {
            alive.current = false;
        };
    }, []);

    const ask = useCallback(async text => {
        if (busy || !text.trim()) {
            return false;
        }
        setBusy(true);
        setAnswer({no: '', close: []});
        const made = await buildWish(text, change ? {connections, program} : null, ai);
        // The student went on to something else meanwhile.
        if (!alive.current) {
            return false;
        }
        setBusy(false);
        if (made.no) {
            setAnswer(made);
            return false;
        }
        if (change) {
            changeBuilt(projectId, made.project, toldAbout(made, email));
        } else {
            openBuilt(made.project, toldAbout(made, email));
        }
        return true;
    }, [ai, busy, change, projectId, connections, program, email, openBuilt, changeBuilt]);

    const clear = useCallback(() => setAnswer({no: '', close: []}), []);
    return Object.assign({ai, busy, ask, clear}, answer);
};

export default useWish;
