import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';

import {parseAiLine} from '../domain/ai/aiLine';
import {usesAi} from '../domain/ai/aiPython';
import {answerLine, cameraKey, placeOf, settle} from '../domain/ai/cameraLink';
import {classifyLook, trainModel} from '../domain/ai/knn';
import {lookOf} from '../domain/ai/looks';
import useBoardLines from '../hooks/useBoardLines';

import {useStudio} from './StudioContext.jsx';
import {useUpload} from './UploadContext.jsx';

const CameraContext = createContext(null);

// A skeleton has to keep up with a hand; the whole picture does with five looks a second.
const LOOK_MS = {hand: 80, body: 80, colour: 120, shape: 120, text: 120, objects: 250, any: 200};
// An old laptop looks less often: at least this many times as long as one look takes goes to everything else.
const REST = 1.5;
// A tab in the background looks more rarely, so a question that finds an older answer looks again.
const FRESH_MS = 500;
// After this long without a picture the board gets no answer any more.
const OLD_MS = 3000;

const loadEye = () => import(/* webpackChunkName: "beginner-camera" */ '../../lib/vision/eye');

const problemOf = err => {
    switch (err && err.name) {
    case 'NotAllowedError':
        return 'Chrome is not allowed to use the camera. Click the camera sign in the address bar, allow it, then try again.';
    case 'NotFoundError':
    case 'OverconstrainedError':
        return 'No camera found. Plug one in, then try again.';
    case 'NotReadableError':
    case 'AbortError':
        return 'Another program is using the camera, such as Zoom or Teams. Close it, then try again.';
    case 'LoadError':
        return 'The camera AI did not load. Check the internet, then try again.';
    default:
        return 'The camera did not start. Try again in Chrome or Edge.';
    }
};

const openCamera = () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return Promise.reject(new Error('No camera support'));
    }
    return navigator.mediaDevices.getUserMedia({video: {width: {ideal: 640}, height: {ideal: 480}}, audio: false});
};

const endStream = stream => {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
    }
};

/**
 * The laptop's camera for Edge AI: one camera for teaching and for the program on the board. Pictures become numbers here
 * and are thrown away at once; none is saved or sent.
 */
const CameraProvider = ({children}) => {
    const {ai, program, view} = useStudio();
    const upload = useUpload();
    const isCamera = Boolean(ai) && ai.kind === 'camera';
    const look = lookOf(ai);
    const lookId = look ? look.id : null;
    const inProgram = isCamera && usesAi(program, ai);
    const wanted = view !== 'start' && (inProgram || (isCamera && view === 'ai'));

    // off | loading | on | error
    const [status, setStatus] = useState('off');
    const [progress, setProgress] = useState(0);
    const [problem, setProblem] = useState('');
    const [stream, setStream] = useState(null);
    const [latest, setLatest] = useState(null);
    const [answer, setAnswer] = useState(null);
    // The program on the board knows other things than the project does now.
    const [other, setOther] = useState(false);

    // What runs now: {stream, video, eye}, or null.
    const run = useRef(null);
    const newest = useRef(null);
    const seen = useRef(null);
    const place = useRef(null);

    const stop = useCallback(() => {
        const mine = run.current;
        run.current = null;
        newest.current = null;
        seen.current = null;
        place.current = null;
        if (mine) {
            endStream(mine.stream);
        }
        setStatus('off');
        setStream(null);
        setLatest(null);
        setAnswer(null);
        setOther(false);
    }, []);

    const start = useCallback(async () => {
        if (run.current) {
            return;
        }
        const mine = {look: lookId};
        run.current = mine;
        setStatus('loading');
        setProgress(0);
        setProblem('');
        try {
            mine.stream = await openCamera();
            const {openEye} = await loadEye().catch(() => {
                throw Object.assign(new Error('Camera code'), {name: 'LoadError'});
            });
            mine.eye = await openEye(mine.look, p => run.current === mine && setProgress(p));
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.srcObject = mine.stream;
            await video.play();
            mine.video = video;
            if (run.current !== mine) {
                endStream(mine.stream);
                return;
            }
            mine.stream.getVideoTracks().forEach(track => {
                track.onended = () => {
                    if (run.current === mine) {
                        stop();
                        setStatus('error');
                        setProblem('The camera went away. Plug it in again, then try again.');
                    }
                };
            });
            setStream(mine.stream);
            setStatus('on');
        } catch (err) {
            endStream(mine.stream);
            if (run.current === mine) {
                run.current = null;
                setStatus('error');
                setProblem(problemOf(err));
            }
        }
    }, [stop, lookId]);

    // Something else to look for needs another AI. A camera that was on stays on.
    useEffect(() => {
        if (run.current && lookId && run.current.look !== lookId) {
            stop();
            start();
        }
    }, [lookId]);

    // The camera's light is only on while the camera is of use.
    useEffect(() => {
        if (!wanted) {
            stop();
            setProblem('');
        }
    }, [wanted, stop]);
    useEffect(() => () => {
        if (run.current) {
            endStream(run.current.stream);
            run.current = null;
        }
    }, []);

    // Sending a program that needs the camera turns it on.
    const sending = upload.phase === 'uploading' && !upload.teaching;
    useEffect(() => {
        if (sending) {
            setOther(false);
            if (inProgram) {
                start();
            }
        }
    }, [sending]);

    const things = (ai && ai.things) || [];
    const model = useMemo(() => (look && look.taught ? trainModel(ai) : null), [look, ai]);
    const known = useRef(null);
    useEffect(() => {
        known.current = {look, model, things};
        seen.current = null;
    }, [look, model, things]);

    /** Looks once. @returns {Array<number>|null} the numbers to teach with; null when there is nothing to learn from */
    const lookNow = useCallback(() => {
        const mine = run.current;
        const {look: now, model: learned, things: wanted} = known.current;
        if (!mine || !mine.video || !now || mine.look !== now.id) {
            return null;
        }
        let saw = null;
        try {
            saw = mine.eye.see(mine.video, wanted);
        } catch (err) {
            return null;
        }
        if (!saw) {
            return null;
        }
        newest.current = Object.assign({at: Date.now()}, saw);
        let id = saw.id || 'nothing';
        if (now.taught) {
            // A hand can be followed before the AI has learned a sign.
            const untaught = now.place ? 'unsure' : null;
            id = saw.f ? (learned ? classifyLook(learned, saw.f, now.id) : untaught) : 'nothing';
        }
        if (id) {
            seen.current = settle(seen.current, id);
        }
        if (now.place) {
            place.current = placeOf(place.current, saw.box, now.id !== 'text');
        }
        return saw.f || null;
    }, []);

    useEffect(() => {
        if (status !== 'on') {
            return undefined;
        }
        let timer;
        const again = () => {
            const began = Date.now();
            lookNow();
            setLatest(newest.current);
            setAnswer(seen.current && seen.current.now);
            const took = Date.now() - began;
            timer = setTimeout(again, Math.max(LOOK_MS[lookId] - took, REST * took));
        };
        timer = setTimeout(again, 0);
        return () => clearTimeout(timer);
    }, [status, lookNow, lookId]);

    const key = cameraKey(things, lookId);
    useBoardLines({
        active: inProgram && status === 'on' && upload.connected && !upload.busy,
        onLine: line => {
            const event = parseAiLine(line);
            if (!event || event.type !== 'question') {
                return;
            }
            setOther(event.key !== key);
            if (event.key !== key) {
                return;
            }
            if (!newest.current || Date.now() - newest.current.at > FRESH_MS) {
                lookNow();
            }
            const id = seen.current && seen.current.now;
            if (id && newest.current && Date.now() - newest.current.at < OLD_MS) {
                import('../../lib/web-serial/serial-monitor').then(mon => {
                    // Once the monitor is closed, the port belongs to an upload.
                    if (mon.isSerialMonitoring()) {
                        return mon.writeSerialMonitor(answerLine(things, id, place.current));
                    }
                    return null;
                }).catch(() => {});
            }
        }
    });

    const mine = Boolean(run.current) && run.current.look === lookId;
    const value = useMemo(() => ({
        status,
        progress,
        problem,
        stream,
        // Right after a change, the last picture still belongs to what it looked for before.
        latest: mine ? latest : null,
        answer: mine ? answer : null,
        other,
        inProgram,
        start,
        stop,
        lookNow
    }), [status, progress, problem, stream, mine, latest, answer, other, inProgram, start, stop, lookNow]);

    return <CameraContext.Provider value={value}>{children}</CameraContext.Provider>;
};

const useCamera = () => {
    const ctx = useContext(CameraContext);
    if (!ctx) {
        throw new Error('useCamera must be used within CameraProvider');
    }
    return ctx;
};

export {CameraProvider, useCamera};
