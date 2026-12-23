import {useCallback, useEffect, useRef, useState} from 'react';

import {isWebSerialSupported} from '../../lib/web-serial/supported-browsers';
import {activeBoard, boardByUsb} from '../domain/boards';
import {boardOf} from '../micropython/boardInfo';

// RST takes a board with its own USB (ESP32-S3) off USB for about half a second. Only a board that
// stays away longer is gone.
const GONE_MS = 1500;

const plainError = text => (/^Timed out waiting/.test(text) ?
    'The board stopped answering. Check the USB cable, then try again.' :
    text);

/**
 * Lazy-loads heavy Web Serial / esptool code only when the user connects or uploads,
 * so Beginner Studio can boot without those libraries.
 */
const useBoardUpload = () => {
    const [phase, setPhase] = useState('idle'); // idle | connecting | uploading | success | error
    const [message, setMessage] = useState('');
    const [progress, setProgress] = useState(null);
    const [log, setLog] = useState('');
    const [connected, setConnected] = useState(false);
    const [portLabel, setPortLabel] = useState('');
    const [boardInfo, setBoardInfo] = useState(null);
    // Which board (domain/boards) is on USB: what its port looks like, until it says so itself.
    const [pluggedIn, setPluggedIn] = useState(null);
    // How often the board came back by itself, for whoever shows what it runs.
    const [returns, setReturns] = useState(0);
    // What a MicroPython program printed while the upload still held the port.
    const [startOutput, setStartOutput] = useState('');
    // Update board: idle | checking | installing | done | error
    const [update, setUpdate] = useState({phase: 'idle', message: '', progress: null});

    const refreshConnection = useCallback(async () => {
        try {
            const portMod = await import('../../lib/web-serial/web-serial-port');
            const ok = portMod.isConnected();
            setConnected(ok);
            setPortLabel(ok ? (portMod.getPortLabel() || 'Board') : '');
            return ok;
        } catch (err) {
            setConnected(false);
            setPortLabel('');
            return false;
        }
    }, []);

    const learnBoard = useCallback(info => {
        setBoardInfo(info || null);
        const found = boardOf(info);
        if (found) {
            setPluggedIn(found);
        }
    }, []);

    const stopWatching = useRef(null);
    const goneTimer = useRef(null);
    useEffect(() => () => {
        clearTimeout(goneTimer.current);
        if (stopWatching.current) {
            stopWatching.current();
        }
    }, []);

    // Follow a board that is unplugged, and the same board when it comes back.
    const watchPort = useCallback(portMod => {
        if (stopWatching.current) {
            return;
        }
        stopWatching.current = portMod.onPortChange(() => {
            clearTimeout(goneTimer.current);
            goneTimer.current = setTimeout(refreshConnection, portMod.isConnected() ? 0 : GONE_MS);
            if (portMod.isConnected()) {
                setReturns(n => n + 1);
            }
        });
    }, [refreshConnection]);

    const connectBoard = useCallback(async () => {
        if (!isWebSerialSupported()) {
            setPhase('error');
            setMessage('Use Chrome or Edge on a computer for Upload.');
            return false;
        }
        setPhase('connecting');
        setMessage(`Pick your ${activeBoard().name}…`);
        setLog('');
        try {
            // Release any Beginner serial-monitor locks before opening the port.
            try {
                const mon = await import('../../lib/web-serial/serial-monitor');
                if (mon.isSerialMonitoring()) {
                    await mon.stopSerialMonitor();
                }
            } catch (e) {
                // ignore
            }
            const portMod = await import('../../lib/web-serial/web-serial-port');
            const {port} = await portMod.requestAndOpenPort(115200);
            setPluggedIn(boardByUsb(port.getInfo().usbVendorId));
            watchPort(portMod);
            await refreshConnection();
            setPhase('idle');
            setMessage('Board connected');
            return true;
        } catch (err) {
            setPhase('error');
            setMessage((err && err.message) || 'Could not connect');
            await refreshConnection();
            return false;
        }
    }, [refreshConnection, watchPort]);

    // The board is there, comes back within a moment, or the student picks one.
    const haveBoard = useCallback(async portMod =>
        portMod.isConnected() || Boolean(await portMod.waitForPort(GONE_MS)) || connectBoard(), [connectBoard]);

    const uploadCode = useCallback(async source => {
        if (!source || !String(source).trim()) {
            setPhase('error');
            setMessage('No code to upload yet.');
            return;
        }
        if (!isWebSerialSupported()) {
            setPhase('error');
            setMessage('Use Chrome or Edge on a computer for Upload.');
            return;
        }

        const uploadState = await import('../../lib/web-serial/upload-state');
        if (uploadState.isUploadInProgress()) {
            return;
        }

        const portMod = await import('../../lib/web-serial/web-serial-port');
        if (!(await haveBoard(portMod))) {
            return;
        }

        setPhase('uploading');
        setMessage('Compiling…');
        setProgress(null);
        setLog('');
        setStartOutput('');

        try {
            const {uploadSketchWebSerial} = await import('../../lib/web-serial/upload-pipeline');
            await uploadSketchWebSerial(
                activeBoard().arduinoDevice,
                source,
                (text, pct) => {
                    setMessage(text);
                    if (pct != null) {
                        setProgress(pct);
                    }
                },
                chunk => {
                    setLog(prev => `${prev}${chunk}`);
                }
            );
            setPhase('success');
            setMessage('Upload complete');
            await refreshConnection();
        } catch (err) {
            setPhase('error');
            setMessage((err && err.message) || 'Upload failed');
            if (err && err.log) {
                setLog(prev => `${prev}${err.log}\n`);
            }
            await refreshConnection();
        }
    }, [haveBoard, refreshConnection]);

    // Put a MicroPython program on the board: no compile, only files over the REPL. The board
    // info comes first; a board without MicroPython stops with a pointer to Update board.
    // config is the Cloud settings file (WiFi, device key) for a Cloud project, else null.
    // aiModel is /ai_model.bin (Uint8Array) for a program that asks the Edge AI, else null.
    const uploadPython = useCallback(async (source, config, aiModel) => {
        // The project's board now: another project may be opened while this one uploads.
        const board = activeBoard();
        if (!source || !String(source).trim()) {
            setPhase('error');
            setMessage('No code to upload yet.');
            return;
        }
        if (!isWebSerialSupported()) {
            setPhase('error');
            setMessage('Use Chrome or Edge on a computer for Upload.');
            return;
        }
        const uploadState = await import('../../lib/web-serial/upload-state');
        if (uploadState.isUploadInProgress()) {
            return;
        }
        const portMod = await import('../../lib/web-serial/web-serial-port');
        if (!(await haveBoard(portMod)) || !uploadState.beginUpload()) {
            return;
        }

        setPhase('uploading');
        setMessage('Checking your board…');
        setProgress(null);
        setLog('');
        setStartOutput('');
        const onProgress = (text, pct) => {
            setMessage(text);
            if (typeof pct === 'number') {
                setProgress(pct);
            }
        };
        const onLog = chunk => setLog(prev => `${prev}${chunk}`);

        const mon = await import('../../lib/web-serial/serial-monitor');
        try {
            const [{uploadMicroPython}, {default: libraryFilesFor}] = await Promise.all([
                import('../micropython/upload'),
                import('../micropython/libraryFiles')
            ]);
            await mon.notifyFlashStarting();
            await portMod.openExistingPort(115200);
            const result = await uploadMicroPython({
                port: portMod.getPort(),
                source,
                board,
                library: libraryFilesFor(board),
                config: config || null,
                aiModel: aiModel || null,
                onProgress,
                onLog,
                isAborted: uploadState.isAbortRequested
            });
            learnBoard(result.info);
            setStartOutput(result.output || '');
            if (result.programError) {
                setPhase('error');
                setMessage(`Your program stopped: ${result.programError}`);
            } else {
                setPhase('success');
                setMessage('Upload complete');
            }
        } catch (err) {
            setPhase('error');
            setMessage(plainError((err && err.message) || 'Upload failed'));
            if (err && err.info) {
                learnBoard(err.info);
            }
            if (err && typeof err.board !== 'undefined') {
                setPluggedIn(err.board);
            }
            if (err && err.traceback) {
                setLog(prev => `${prev}${err.traceback}\n`);
            }
        } finally {
            uploadState.endUpload();
            mon.notifyFlashComplete();
            await refreshConnection();
        }
    }, [haveBoard, refreshConnection, learnBoard]);

    // Update board keeps its own status, so the Upload button does not show Done for it.
    const runOnBoard = useCallback(async (step, task) => {
        if (!isWebSerialSupported()) {
            setUpdate({phase: 'error', message: 'Use Chrome or Edge on a computer for Upload.', progress: null});
            return null;
        }
        const uploadState = await import('../../lib/web-serial/upload-state');
        if (uploadState.isUploadInProgress()) {
            return null;
        }
        const portMod = await import('../../lib/web-serial/web-serial-port');
        if (!(await haveBoard(portMod)) || !uploadState.beginUpload()) {
            return null;
        }
        setUpdate({phase: step, message: '', progress: null});
        const mon = await import('../../lib/web-serial/serial-monitor');
        try {
            await mon.notifyFlashStarting();
            await portMod.openExistingPort(115200);
            return await task(portMod, uploadState);
        } catch (err) {
            setUpdate({phase: 'error', message: plainError((err && err.message) || 'Update failed'), progress: null});
            return null;
        } finally {
            uploadState.endUpload();
            mon.notifyFlashComplete();
            await refreshConnection();
        }
    }, [haveBoard, refreshConnection]);

    const appendLog = useCallback(chunk => setLog(prev => `${prev}${chunk}`), []);

    // What the board runs now, for the Update board dialog.
    const checkBoard = useCallback(() => runOnBoard('checking', async portMod => {
        const {checkBoard: readBoard} = await import('../micropython/upload');
        const info = await readBoard({port: portMod.getPort(), onLog: appendLog});
        learnBoard(info);
        setUpdate({phase: 'idle', message: '', progress: null});
        return info;
    }), [runOnBoard, appendLog, learnBoard]);

    // Flash the bundled TinkerBit firmware for the board that is plugged in, then its boot.py. Erases
    // the board's program and Cloud settings.
    const updateBoard = useCallback(() => runOnBoard('installing', async (portMod, uploadState) => {
        const step = (text, pct) => setUpdate(prev => ({
            phase: 'installing',
            message: text,
            progress: typeof pct === 'number' ? pct : prev.progress
        }));
        const [{installLibrary}, firmware, {default: libraryFilesFor}] = await Promise.all([
            import('../micropython/upload'),
            import('../micropython/installFirmware'),
            import('../micropython/libraryFiles')
        ]);
        setLog('');
        step('MicroPython: getting the firmware…', 0);
        const port = portMod.getPort();
        const board = await firmware.installFirmware(
            port,
            (text, pct) => step(`MicroPython: ${text}`, typeof pct === 'number' ? Math.round(pct * 0.9) : pct),
            appendLog
        );
        if (!(await portMod.waitForRestart(port))) {
            throw new Error('The firmware is on the board, but the board did not come back. ' +
                'Unplug it, plug it back in, then press Update board again.');
        }
        await portMod.reopenPort(115200);
        const info = await installLibrary({
            port: portMod.getPort(),
            board,
            library: libraryFilesFor(board),
            onProgress: (text, pct) => step(text, 90 + Math.round(pct / 10)),
            onLog: appendLog,
            isAborted: uploadState.isAbortRequested
        });
        learnBoard(info);
        setUpdate({phase: 'done', message: '', progress: 100});
        return info;
    }), [runOnBoard, appendLog, learnBoard]);

    const clearUpdate = useCallback(() => setUpdate({phase: 'idle', message: '', progress: null}), []);

    const cancelUpload = useCallback(() => {
        import('../../lib/web-serial/upload-state').then(mod => {
            mod.requestAbort();
            setMessage('Cancelling…');
        }).catch(() => {});
    }, []);

    return {
        phase,
        message,
        progress,
        log,
        connected,
        portLabel,
        returns,
        supported: isWebSerialSupported(),
        busy: phase === 'uploading' || phase === 'connecting' ||
            update.phase === 'checking' || update.phase === 'installing',
        boardInfo,
        pluggedIn,
        startOutput,
        update,
        checkBoard,
        updateBoard,
        clearUpdate,
        connectBoard,
        uploadCode,
        uploadPython,
        cancelUpload,
        refreshConnection
    };
};

export default useBoardUpload;
