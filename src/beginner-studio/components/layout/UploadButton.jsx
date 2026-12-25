import React, {useCallback, useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {friendlyUpload} from '../../domain/friendlyUpload';
import {canLeave} from '../../../iot/router';
import buttonStyle from '../shared/buttonStyle';

import DoneNote from './DoneNote.jsx';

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
            border: `2px solid ${{error: K.red, warn: K.orange}[tone] || K.green}`,
            borderRadius: 14,
            padding: '14px 16px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            fontSize: 15,
            lineHeight: 1.45,
            color: K.text
        }}
    >
        <button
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
        </button>
        <div style={{paddingRight: 16}}>{children}</div>
    </div>
);

const UploadButton = () => {
    const {K, setShowCloudSetup, view, setView, connections} = useStudio();
    const upload = useUpload();
    const {phase, progress, connected, busy, onBoard, cloudNote, setCloudNote, aiNote, setAiNote} = upload;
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

    // What to expect now is told once for each way of plugging in, not after every upload.
    const wiring = connections.map(c => `${c.moduleId}-${c.portId}`).sort()
        .join();
    const told = useRef(null);
    const [tell, setTell] = useState(false);
    const box = useRef(null);
    const stopTelling = useCallback(() => setTell(false), []);
    useEffect(() => {
        if (!onBoard) {
            setTell(false);
        } else if (phase === 'success' && told.current !== wiring) {
            told.current = wiring;
            setTell(true);
        }
    }, [onBoard, phase, wiring]);
    const telling = tell && onBoard && (view === 'build' || view === 'code');
    useEffect(() => {
        if (!telling) {
            return;
        }
        const away = event => {
            if (box.current && !box.current.contains(event.target)) {
                setTell(false);
            }
        };
        document.addEventListener('pointerdown', away);
        return () => document.removeEventListener('pointerdown', away);
    }, [telling]);

    const uploading = phase === 'uploading';
    const failed = phase === 'error';

    let label = connected ? 'Upload' : 'Connect board';
    let kind = 'gold';
    if (phase === 'connecting') {
        label = 'Connecting…';
    } else if (uploading) {
        label = `Uploading… ${progress || 0}%`;
    } else if (showDone) {
        label = 'Done!';
        kind = 'primary';
    } else if (failed) {
        label = 'Try again';
        kind = 'danger';
    }

    const handleClick = () => {
        setErrorOpen(false);
        if (connected || failed) {
            upload.handleUpload();
        } else {
            upload.connectBoard();
        }
    };

    const pct = uploading ? Math.max(4, progress || 0) : 100;

    return (
        <div ref={box} style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 6}}>
            {busy ? (
                <span
                    className="tb-wide"
                    role="status"
                    title={friendly.text}
                    style={{
                        maxWidth: 180,
                        fontSize: 13,
                        color: K.sub,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                    }}
                >
                    {friendly.text}
                </span>
            ) : null}
            <button
                type="button"
                onClick={handleClick}
                disabled={busy}
                title={connected ? 'Send your program to the board' : 'Plug in your board with USB, then click here'}
                style={Object.assign(buttonStyle(K, kind), {
                    minWidth: 146,
                    cursor: busy ? 'default' : 'pointer',
                    opacity: phase === 'connecting' ? 0.75 : 1
                }, uploading ? {background: `linear-gradient(90deg, ${K.gold} ${pct}%, #FBE7BC ${pct}%)`, color: K.onGold} : null)}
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
                        Open Cloud setup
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

            {!cloudNote && !aiNote && failed && errorOpen ? (
                <Popover
                    K={K}
                    tone="error"
                    onClose={() => setErrorOpen(false)}
                >
                    <div style={{fontWeight: 600}}>{friendly.text}</div>
                    {friendly.tip ? (
                        <div style={{marginTop: 6, color: K.sub}}>{friendly.tip}</div>
                    ) : null}
                </Popover>
            ) : null}

            {!cloudNote && !aiNote && telling ? (
                <Popover
                    K={K}
                    tone="ok"
                    onClose={stopTelling}
                >
                    <DoneNote onClose={stopTelling} />
                </Popover>
            ) : null}
        </div>
    );
};

export default UploadButton;
