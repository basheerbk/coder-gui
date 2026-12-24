import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';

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
    const {uploadPython, connectBoard: pickBoard} = upload;
    const cloudOn = hasCloud(connections);
    const aiUsed = usesAi(program) ? ai : null;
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

    const handleUpload = useCallback(() => {
        sent.current = {code: generatedCode, ai: aiUsed};
        setCloudNote('');
        setAiNote('');
        const aiProblem = aiPythonUploadProblem(connections, program, ai);
        if (aiProblem) {
            setAiNote(aiProblem);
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
        const problem = cloudUploadProblem(connections, cloud, secrets);
        if (problem) {
            setCloudNote(problem);
            return;
        }
        uploadSecrets.current = secrets;
        beginLive();
        uploadPython(generatedCode, micropythonCloudConfig(cloud, secrets), aiModel);
    }, [connections, program, cloud, ai, aiUsed, generatedCode, uploadPython, beginLive]);

    // The board that is picked now can be another one, with another program.
    const connectBoard = useCallback(() => {
        setRunning(null);
        return pickBoard();
    }, [pickBoard]);

    /** Puts the Edge AI recorder on the board in place of the program (the next Upload brings it back). */
    const uploadRecorder = useCallback(kind => {
        sent.current = null;
        setCloudNote('');
        setAiNote('');
        uploadSecrets.current = null;
        uploadPython(generatePythonRecorder(kind, connections), null, null);
    }, [connections, uploadPython]);

    // The WiFi password and device key must never reach the screen, even inside raw tool output.
    const message = maskSecrets(upload.message, uploadSecrets.current);
    const log = maskSecrets(upload.log, uploadSecrets.current);

    const value = useMemo(() => Object.assign({}, upload, {
        message,
        log,
        cloudNote,
        setCloudNote,
        aiNote,
        setAiNote,
        connectBoard,
        handleUpload,
        uploadRecorder,
        cloudLive,
        hasCode: Boolean(generatedCode),
        onBoard: Boolean(running) && running.code === generatedCode && running.ai === aiUsed
    }), [running, aiUsed, upload, message, log, cloudNote, aiNote, connectBoard, handleUpload, uploadRecorder, cloudLive, generatedCode]);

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
