import React, {useCallback, useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {GET_READY, SEND, friendlyUpload} from '../../domain/friendlyUpload';
import {cables} from '../../domain/guide';
import {keepPlugged, readPlugged, wiringOf} from '../../domain/plugged';
import {canLeave} from '../../../iot/router';
import {GOES_ON, needsBoot} from '../../micropython/holdBoot';
import buttonStyle from '../shared/buttonStyle';

import DoneNote from './DoneNote.jsx';
import PlugNote from './PlugNote.jsx';

const DONE_MS = 4000;

const Popover = ({K, tone, children, onClose}) => (
    <div
        role={tone === 'error' ? 'alert' : 'status'}
        style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 340,
            zIndex: 50,
            background: K.panel,
            border: `2px solid ${{error: K.red, warn: K.orange, plug: K.ink}[tone] || K.green}`,
            borderRadius: 14,
            padding: '14px 16px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            fontSize: 15,
            lineHeight: 1.45,
            color: K.text
        }}
    >
        {onClose ? <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            style={{
                position: 'absolute',
                top: 4,
                right: 6,
                border: 'none',
                background: 'transparent',
                color: K.dim,
                fontSize: 18,
                cursor: 'pointer'
            }}
        >
            ×
        </button> : null}
        <div style={{paddingRight: 16}}>{children}</div>
    </div>
);

const STEPS = ['Hold BOOT on the board', 'Press RESET once', 'Let go of BOOT'];

const BootSteps = ({K}) => (
    <div data-boot>
        <b>Your board needs your help:</b>
        <ol style={{margin: '8px 0', paddingLeft: 24}}>
            {STEPS.map(step => <li key={step} style={{padding: '3px 0', fontWeight: 600}}>{step}</li>)}
        </ol>
        <div style={{color: K.sub}}>{GOES_ON}</div>
    </div>
);

/**
 * The one gold button: it leads the program to the board. On the way it says what to plug in, lets the student
 * choose the board and gets a new board ready, but only what is still missing. After that it just sends.
 */
const UploadButton = () => {
    const {K, setShowCloudSetup, view, setView, connections} = useStudio();
    const upload = useUpload();
    const {progress, connected, busy, onBoard, cloudNote, setCloudNote, aiNote, setAiNote} = upload;
    // While the board is made ready to learn, the Edge AI page tells how it goes.
    const phase = upload.teaching ? 'idle' : upload.phase;
    const {canSend, handleUpload, getReady, prepare} = upload;
    const readyFailed = !upload.teaching && upload.readyFailed;
    const installing = !upload.teaching && upload.update.phase === 'installing';
    const askForBoot = installing && needsBoot(upload.update);
    const noteAction = Object.assign(buttonStyle(K, 'primary', false, true), {marginTop: 10});
    const friendly = friendlyUpload(upload);
    const [showDone, setShowDone] = useState(false);
    const [errorOpen, setErrorOpen] = useState(false);

    useEffect(() => {
        if (phase === 'success') {
            setShowDone(true);
            const timer = setTimeout(() => setShowDone(false), DONE_MS);
            return () => clearTimeout(timer);
        }
        setShowDone(false);
        setErrorOpen(phase === 'error');
    }, [phase, upload.message]);

    // 'plug' before sending: what goes where. 'done' after it: what to expect. Each only when the cables changed.
    const [note, setNote] = useState('');
    const closeNote = useCallback(() => setNote(''), []);
    const wires = cables(connections);
    const wiring = wiringOf(wires);
    const [plugged, setPlugged] = useState(readPlugged);
    const told = useRef(null);
    const box = useRef(null);
    useEffect(() => {
        if (!onBoard) {
            setNote(now => (now === 'done' ? '' : now));
        } else if (phase === 'success' && told.current !== wiring) {
            told.current = wiring;
            setNote('done');
        }
    }, [onBoard, phase, wiring]);
    const telling = note === 'done' && onBoard && (view === 'build' || view === 'code');
    const plugging = note === 'plug' && !busy;
    const noteOpen = telling || plugging;
    useEffect(() => {
        if (!noteOpen) {
            return;
        }
        const away = event => {
            if (event.key === 'Escape' || (event.type === 'pointerdown' && box.current && !box.current.contains(event.target))) {
                closeNote();
            }
        };
        document.addEventListener('pointerdown', away);
        document.addEventListener('keydown', away);
        return () => {
            document.removeEventListener('pointerdown', away);
            document.removeEventListener('keydown', away);
        };
    }, [noteOpen, closeNote]);

    const uploading = phase === 'uploading';
    const failed = phase === 'error';

    let label = SEND;
    let kind = 'gold';
    let done = 0;
    if (installing) {
        done = upload.update.progress || 0;
        label = `Getting ready… ${done}%`;
    } else if (phase === 'connecting') {
        label = 'Choose your board…';
    } else if (uploading) {
        done = progress || 0;
        label = `Sending… ${done}%`;
    } else if (showDone) {
        label = 'Done!';
        kind = 'primary';
    } else if (failed) {
        label = 'Try again';
        kind = 'danger';
    }

    const send = () => {
        closeNote();
        setErrorOpen(false);
        handleUpload();
    };
    const plugIsDone = () => {
        keepPlugged(wiring);
        setPlugged(wiring);
        send();
    };
    const makeReady = () => {
        setErrorOpen(false);
        getReady();
    };
    const handleClick = () => {
        if (readyFailed) {
            makeReady();
        } else if (canSend()) {
            if (upload.supported && wiring !== plugged && (wires.length || !connected)) {
                setErrorOpen(false);
                prepare();
                setNote('plug');
            } else {
                send();
            }
        }
    };

    const pct = Math.max(4, done);

    return (
        <div ref={box} style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 6}}>
            {busy && !upload.teaching ? (
                <span
                    className="tb-wide"
                    role="status"
                    title={installing ? null : friendly.text}
                    style={{
                        maxWidth: 180,
                        fontSize: 13,
                        color: K.sub,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                    }}
                >
                    {installing ? 'Keep the USB cable in' : friendly.text}
                </span>
            ) : null}
            <button
                type="button"
                onClick={handleClick}
                disabled={busy}
                title="Send your program to the board"
                style={Object.assign(buttonStyle(K, kind), {
                    minWidth: 172,
                    cursor: busy ? 'default' : 'pointer',
                    opacity: phase === 'connecting' ? 0.75 : 1
                }, uploading || installing ? {background: `linear-gradient(90deg, ${K.gold} ${pct}%, #FBE7BC ${pct}%)`, color: K.onGold} : null)}
            >
                {label}
            </button>
            {uploading ? (
                <button
                    type="button"
                    onClick={upload.cancelUpload}
                    style={buttonStyle(K, 'quiet', false, true)}
                >
                    Cancel
                </button>
            ) : null}

            {cloudNote ? (
                <Popover
                    K={K}
                    tone="warn"
                    onClose={() => setCloudNote('')}
                >
                    <div>{cloudNote}</div>
                    <button
                        type="button"
                        onClick={() => {
                            setCloudNote('');
                            setShowCloudSetup(true);
                        }}
                        style={noteAction}
                    >
                        Open IoT
                    </button>
                </Popover>
            ) : null}

            {aiNote ? (
                <Popover
                    K={K}
                    tone="warn"
                    onClose={() => setAiNote('')}
                >
                    <div>{aiNote}</div>
                    <button
                        type="button"
                        onClick={() => {
                            if (view === 'cloud' && !canLeave()) {
                                return;
                            }
                            setAiNote('');
                            setView('ai');
                        }}
                        style={noteAction}
                    >
                        Open Edge AI
                    </button>
                </Popover>
            ) : null}

            {askForBoot ? (
                <Popover K={K} tone="plug">
                    <BootSteps K={K} />
                </Popover>
            ) : null}

            {!cloudNote && !aiNote && plugging ? (
                <Popover
                    K={K}
                    tone="plug"
                    onClose={closeNote}
                >
                    <PlugNote onReady={plugIsDone} />
                </Popover>
            ) : null}

            {!cloudNote && !aiNote && !plugging && failed && !installing && errorOpen ? (
                <Popover
                    K={K}
                    tone="error"
                    onClose={() => setErrorOpen(false)}
                >
                    <div style={{fontWeight: 600}}>{friendly.text}</div>
                    {friendly.tip ? (
                        <div style={{marginTop: 6, color: K.sub}}>{friendly.tip}</div>
                    ) : null}
                    {friendly.ready || readyFailed ? (
                        <button type="button" onClick={makeReady} style={noteAction}>
                            {readyFailed ? 'Try again' : GET_READY}
                        </button>
                    ) : null}
                </Popover>
            ) : null}

            {!cloudNote && !aiNote && telling ? (
                <Popover
                    K={K}
                    tone="ok"
                    onClose={closeNote}
                >
                    <DoneNote onClose={closeNote} />
                </Popover>
            ) : null}
        </div>
    );
};

export default UploadButton;
