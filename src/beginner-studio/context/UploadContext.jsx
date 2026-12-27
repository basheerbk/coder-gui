import React, {createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';

import {aiModelBytes, aiPythonUploadProblem, usesAi} from '../domain/ai/aiPython';
import {cloudUploadProblem, hasCloud} from '../domain/cloud';
import {maskSecrets, readSecrets} from '../domain/cloudSecrets';
import {generatePythonRecorder, micropythonCloudConfig} from '../domain/pycodegen';
import useBoardUpload from '../hooks/useBoardUpload.js';
import useCloudLive from '../hooks/useCloudLive.js';

import {useStudio} from './StudioContext.jsx';

const UploadContext = createContext(null);

/** One board connection and upload state, shared by the top-bar button and the code panel. */
const UploadProvider = ({children}) => {
    const {connections, program, cloud, ai, generatedCode, view} = useStudio();
    const upload = useBoardUpload();
    const [cloudNote, setCloudNote] = useState('');
    const [aiNote, setAiNote] = useState('');
    const uploadSecrets = useRef(null);
    // The program that was sent last, and the one the board is known to run: {code, ai}.
    const sent = useRef(null);
    const [running, setRunning] = useState(null);
    const {uploadPython, connectBoard: pickBoard, updateBoard} = upload;
    const cloudOn = hasCloud(connections);
    const aiUsed = usesAi(program, ai) ? ai : null;
    const cloudLive = useCloudLive({
        cloud,
        uploadPhase: upload.phase,
        enabled: cloudOn && Boolean(cloud),
        watching: view === 'cloud',
        startOutput: upload.startOutput
    });
    const beginLive = cloudLive.begin;

    useEffect(() => {
        if (upload.phase === 'success') {
            setRunning(sent.current);
        } else if (upload.phase === 'uploading') {
            setRunning(null);
        }
    }, [upload.phase]);

    /** Is there anything to do in Studio before this program can go? A note says what. */
    const canSend = useCallback(() => {
        const aiProblem = aiPythonUploadProblem(connections, program, ai);
        const secrets = cloud ? readSecrets(cloud.email, cloud.deviceId) : null;
        const cloudProblem = !aiProblem && hasCloud(connections) ? cloudUploadProblem(connections, cloud, secrets) : null;
        setAiNote(aiProblem || '');
        setCloudNote(cloudProblem || '');
        return !aiProblem && !cloudProblem;
    }, [connections, program, cloud, ai]);

    // The recorder that was sent last, or null for the student's own program.
    const recorder = useRef(null);
    // Whose upload the messages are about: the program's (gold button) or the recorder's (Edge AI page).
    const [teaching, setTeaching] = useState(false);
    useLayoutEffect(() => {
        if (upload.phase === 'connecting' || upload.phase === 'uploading') {
            setTeaching(Boolean(recorder.current));
        }
    }, [upload.phase]);
    // Getting the board ready was asked for here, not in the menu, so its error belongs to the gold button.
    const [asked, setAsked] = useState(false);

    const handleUpload = useCallback(() => {
        sent.current = {code: generatedCode, ai: aiUsed};
        recorder.current = null;
        setAsked(false);
        if (!canSend()) {
            return;
        }
        // What the AI learned goes in its own file, not in the program.
        const aiModel = aiUsed ? aiModelBytes(aiUsed) : null;
        if (!hasCloud(connections)) {
            uploadSecrets.current = null;
            uploadPython(generatedCode, null, aiModel);
            return;
        }
        const secrets = cloud ? readSecrets(cloud.email, cloud.deviceId) : null;
        uploadSecrets.current = secrets;
        beginLive();
        uploadPython(generatedCode, micropythonCloudConfig(cloud, secrets), aiModel);
    }, [canSend, connections, cloud, aiUsed, generatedCode, uploadPython, beginLive]);

    // The board that is picked now can be another one, with another program.
    const connectBoard = useCallback(() => {
        setRunning(null);
        return pickBoard();
    }, [pickBoard]);

    /** Puts the Edge AI recorder on the board in place of the program (the next Upload brings it back). */
    const uploadRecorder = useCallback(kind => {
        sent.current = null;
        recorder.current = kind;
        setAsked(false);
        setCloudNote('');
        setAiNote('');
        uploadSecrets.current = null;
        uploadPython(generatePythonRecorder(kind, connections), null, null);
    }, [connections, uploadPython]);

    /** Puts the TinkerBit firmware on a new board, then sends what did not fit on it. */
    const resend = useRef(null);
    resend.current = () => (recorder.current ? uploadRecorder(recorder.current) : handleUpload());
    const getReady = useCallback(async () => {
        setAsked(true);
        if (await updateBoard()) {
            resend.current();
        }
    }, [updateBoard]);
    const readyFailed = asked && Boolean(upload.update) && upload.update.phase === 'error';

    // The WiFi password and device key must never reach the screen, even inside raw tool output.
    const message = maskSecrets(readyFailed ? upload.update.message : upload.message, uploadSecrets.current);
    const log = maskSecrets(upload.log, uploadSecrets.current);

    const value = useMemo(() => Object.assign({}, upload, {
        message,
        log,
        cloudNote,
        setCloudNote,
        aiNote,
        setAiNote,
        connectBoard,
        canSend,
        handleUpload,
        getReady,
        readyFailed,
        teaching,
        uploadRecorder,
        cloudLive,
        hasCode: Boolean(generatedCode),
        onBoard: Boolean(running) && running.code === generatedCode && running.ai === aiUsed
    }), [running, aiUsed, upload, message, log, cloudNote, aiNote, connectBoard, canSend, handleUpload,
        getReady, readyFailed, teaching, uploadRecorder, cloudLive, generatedCode]);

    return (
        <UploadContext.Provider value={value}>
            {children}
        </UploadContext.Provider>
    );
};

const useUpload = () => {
    const ctx = useContext(UploadContext);
    if (!ctx) {
        throw new Error('useUpload must be used within UploadProvider');
    }
    return ctx;
};

export {UploadProvider, useUpload};
