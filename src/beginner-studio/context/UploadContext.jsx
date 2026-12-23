import React, {createContext, useCallback, useContext, useMemo, useRef, useState} from 'react';

import {aiModelBytes, aiPythonUploadProblem, usesAi} from '../domain/ai/aiPython';
import {cloudUploadProblem, hasCloud} from '../domain/cloud';
import {maskSecrets, readSecrets} from '../domain/cloudSecrets';
import {generatePythonRecorder, micropythonBaud, micropythonCloudConfig} from '../domain/pycodegen';
import useBoardUpload from '../hooks/useBoardUpload.js';
import useCloudLive from '../hooks/useCloudLive.js';

import {useStudio} from './StudioContext.jsx';

const UploadContext = createContext(null);

/** One board connection and upload state, shared by the top-bar button and the code panel. */
const UploadProvider = ({children}) => {
    const {board, connections, program, cloud, ai, generatedCode, view} = useStudio();
    const upload = useBoardUpload();
    const [cloudNote, setCloudNote] = useState('');
    const [aiNote, setAiNote] = useState('');
    const uploadSecrets = useRef(null);
    const {uploadPython, connected, pluggedIn} = upload;
    // The board on USB when the project is for another one, else null.
    const wrongBoard = connected && pluggedIn && pluggedIn.id !== board ? pluggedIn : null;
    const cloudOn = hasCloud(connections);
    const cloudLive = useCloudLive({
        cloud,
        uploadPhase: upload.phase,
        enabled: cloudOn && Boolean(cloud),
        watching: view === 'cloud',
        baud: micropythonBaud(connections),
        startOutput: upload.startOutput
    });
    const beginLive = cloudLive.begin;

    const handleUpload = useCallback(() => {
        setCloudNote('');
        setAiNote('');
        const aiProblem = aiPythonUploadProblem(connections, program, ai);
        if (aiProblem) {
            setAiNote(aiProblem);
            return;
        }
        // What the AI learned goes in its own file, not in the program.
        const aiModel = usesAi(program) ? aiModelBytes(ai) : null;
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
    }, [connections, program, cloud, ai, generatedCode, uploadPython, beginLive]);

    /** Puts the Edge AI recorder on the board in place of the program (the next Upload brings it back). */
    const uploadRecorder = useCallback(kind => {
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
        wrongBoard,
        handleUpload,
        uploadRecorder,
        cloudLive,
        hasCode: Boolean(generatedCode)
    }), [upload, message, log, cloudNote, aiNote, wrongBoard, handleUpload, uploadRecorder, cloudLive, generatedCode]);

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
