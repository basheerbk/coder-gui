import {useCallback, useEffect, useRef, useState} from 'react';

import {useCamera} from '../context/CameraContext.jsx';
import {AI_LIMITS} from '../domain/ai/aiKinds';

// Ten pictures in three seconds: time to move the thing around a little.
const PICTURE_MS = 300;

/**
 * Records examples from the laptop's camera, with the same results as useAiRecorder gives for the board.
 * @param {Function} options.onTake (thingId, examples) when a recording ends with examples
 * @param {number} options.wait seconds to get ready before the first picture
 * @param {Function} options.setBusy tells the studio a recording is running (pauses undo)
 * @returns {object} {board, latest, recording, record, stop}
 */
const useCameraTeacher = ({onTake, setBusy, wait = 0}) => {
    const {status, latest, lookNow} = useCamera();
    const [recording, setRecording] = useState(null);
    const rec = useRef(null);
    const callbacks = useRef({onTake, setBusy});
    callbacks.current = {onTake, setBusy};
    const mounted = useRef(true);
    const on = status === 'on';

    const finish = useCallback(() => {
        const r = rec.current;
        if (!r) {
            return;
        }
        rec.current = null;
        clearInterval(r.timer);
        if (mounted.current) {
            setRecording(null);
        }
        callbacks.current.setBusy(false);
        if (r.examples.length) {
            callbacks.current.onTake(r.thing, r.examples);
        }
    }, []);

    /** Records up to `room` pictures of a thing (10 at a time), then stops by itself. */
    const record = useCallback((thing, room) => {
        if (rec.current || !on || room <= 0) {
            return;
        }
        const target = Math.min(AI_LIMITS.takeSize, room);
        const r = {thing, examples: [], target};
        rec.current = r;
        const from = Date.now() + (1000 * wait);
        setRecording({thing, got: 0, target, wait});
        callbacks.current.setBusy(true);
        r.timer = setInterval(() => {
            const left = Math.ceil((from - Date.now()) / 1000);
            if (left > 0) {
                setRecording({thing, got: 0, target, wait: left});
                return;
            }
            // Without a hand in the picture there is nothing to learn, so it waits for one.
            const f = lookNow();
            if (!f) {
                return;
            }
            r.examples.push(f);
            setRecording({thing, got: r.examples.length, target});
            if (r.examples.length >= target) {
                finish();
            }
        }, PICTURE_MS);
    }, [on, lookNow, finish, wait]);

    // The camera going off, or leaving the page, ends a recording and keeps what it got.
    useEffect(() => {
        if (!on) {
            finish();
        }
    }, [on, finish]);
    useEffect(() => () => {
        mounted.current = false;
        finish();
    }, [finish]);

    return {board: on ? 'ready' : 'off', latest, recording, record, stop: finish};
};

export default useCameraTeacher;
