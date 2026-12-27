import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';

import {parseAiLine} from '../domain/ai/aiLine';
import {usesAi} from '../domain/ai/aiPython';
import {answerLine, cameraKey, settle} from '../domain/ai/cameraLink';
import {classify, trainModel} from '../domain/ai/knn';
import useBoardLines from '../hooks/useBoardLines';

import {useStudio} from './StudioContext.jsx';
import {useUpload} from './UploadContext.jsx';

const CameraContext = createContext(null);

// Five looks a second keep up with a hand and leave an old laptop cool.
const LOOK_MS = 200;
// A tab in the background looks more rarely, so a question that finds an older answer looks again.
const FRESH_MS = 500;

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
    const inProgram = isCamera && usesAi(program);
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

    const stop = useCallback(() => {
        const mine = run.current;
        run.current = null;
        newest.current = null;
        seen.current = null;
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
        const mine = {};
        run.current = mine;
        setStatus('loading');
        setProgress(0);
        setProblem('');
        try {
            mine.stream = await openCamera();
            const {openEye} = await loadEye().catch(() => {
                throw Object.assign(new Error('Camera code'), {name: 'LoadError'});
            });
            mine.eye = await openEye(p => run.current === mine && setProgress(p));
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
    }, [stop]);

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

    const model = useMemo(() => (isCamera ? trainModel(ai) : null), [isCamera, ai]);
    const modelRef = useRef(model);
    useEffect(() => {
        modelRef.current = model;
        seen.current = null;
    }, [model]);

    /** Looks once. @returns {Array<number>|null} the picture as numbers */
    const look = useCallback(() => {
        const mine = run.current;
        if (!mine || !mine.video) {
            return null;
        }
        let f = null;
        try {
            f = mine.eye.look(mine.video);
        } catch (err) {
            return null;
        }
        if (!f) {
            return null;
        }
        const at = Date.now();
        newest.current = {f, at};
        if (modelRef.current) {
            const result = classify(modelRef.current, f);
            seen.current = settle(seen.current, result.unsure ? 'unsure' : result.thing.id);
        }
        return f;
    }, []);

    useEffect(() => {
        if (status !== 'on') {
            return undefined;
        }
        const timer = setInterval(() => {
            if (look()) {
                setLatest(newest.current);
                setAnswer(seen.current && seen.current.now);
            }
        }, LOOK_MS);
        return () => clearInterval(timer);
    }, [status, look]);

    const things = (ai && ai.things) || [];
    const key = cameraKey(things);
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
                look();
            }
            const id = seen.current && seen.current.now;
            if (id) {
                import('../../lib/web-serial/serial-monitor').then(mon => {
                    // Once the monitor is closed, the port belongs to an upload.
                    if (mon.isSerialMonitoring()) {
                        return mon.writeSerialMonitor(answerLine(things, things.find(t => t.id === id) || null));
                    }
                    return null;
                }).catch(() => {});
            }
        }
    });

    const value = useMemo(() => ({
        status,
        progress,
        problem,
        stream,
        latest,
        answer,
        other,
        inProgram,
        start,
        stop,
        look
    }), [status, progress, problem, stream, latest, answer, other, inProgram, start, stop, look]);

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
