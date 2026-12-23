import React, {useEffect, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {activeBoard} from '../../domain/boards';
import {friendlyUpload} from '../../domain/friendlyUpload';
import {canLeave} from '../../../iot/router';

const DONE_MS = 4000;

const Popover = ({K, tone, children, onClose}) => (
    <div
        role={tone === 'error' ? 'alert' : 'status'}
        style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 290,
            zIndex: 50,
            background: K.panel,
            border: `1px solid ${tone === 'error' ? K.red : K.orange}`,
            borderRadius: 10,
            padding: '10px 12px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
            fontSize: 12,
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
                fontSize: 16,
                cursor: 'pointer'
            }}
        >
            ×
        </button>
        <div style={{paddingRight: 16}}>{children}</div>
    </div>
);

const UploadButton = () => {
    const {K, setShowCloudSetup, view, setView, chooseBoard} = useStudio();
    const upload = useUpload();
    const {phase, progress, connected, busy, cloudNote, setCloudNote, aiNote, setAiNote} = upload;
    const {boardNote, setBoardNote, wrongBoard} = upload;
    const noteAction = {
        marginTop: 8,
        border: 'none',
        background: K.accent,
        color: '#fff',
        borderRadius: 6,
        padding: '5px 10px',
        fontSize: 12,
        fontWeight: 600,
        cursor: 'pointer'
    };
    const friendly = friendlyUpload(upload);
    const [showDone, setShowDone] = useState(false);
    const [errorOpen, setErrorOpen] = useState(false);
    // The wrong board the student already heard about, until it is unplugged.
    const [seenBoard, setSeenBoard] = useState(null);

    useEffect(() => {
        if (!connected) {
            setSeenBoard(null);
        }
    }, [connected]);

    useEffect(() => {
        if (phase === 'success') {
            setShowDone(true);
            const timer = setTimeout(() => setShowDone(false), DONE_MS);
            return () => clearTimeout(timer);
        }
        setShowDone(false);
        setErrorOpen(phase === 'error');
    }, [phase, upload.message]);

    const uploading = phase === 'uploading';
    const failed = phase === 'error';

    let label = connected ? 'Upload' : 'Connect board';
    let color = K.accent;
    if (phase === 'connecting') {
        label = 'Connecting…';
    } else if (uploading) {
        label = `Uploading… ${progress || 0}%`;
    } else if (showDone) {
        label = 'Done!';
        color = K.green;
    } else if (failed) {
        label = 'Try again';
        color = K.red;
    }

    const handleClick = () => {
        setErrorOpen(false);
        if (connected || failed) {
            upload.handleUpload();
        } else {
            upload.connectBoard();
        }
    };

    const switchButton = wrongBoard ? (
        <button
            type="button"
            onClick={() => {
                setErrorOpen(false);
                setSeenBoard(wrongBoard.id);
                chooseBoard(wrongBoard.id);
            }}
            style={noteAction}
        >
            {`Switch to ${wrongBoard.name}`}
        </button>
    ) : null;
    const quiet = !cloudNote && !aiNote && !boardNote;

    const pct = uploading ? Math.max(4, progress || 0) : 100;

    return (
        <div style={{position: 'relative', display: 'flex', alignItems: 'center', gap: 6}}>
            {busy ? (
                <span
                    role="status"
                    title={friendly.text}
                    style={{
                        maxWidth: 220,
                        fontSize: 11,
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
                style={{
                    minWidth: 128,
                    height: 34,
                    border: 'none',
                    background: uploading ?
                        `linear-gradient(90deg, ${color} ${pct}%, ${color}66 ${pct}%)` :
                        color,
                    color: '#fff',
                    borderRadius: 9,
                    padding: '0 18px',
                    fontSize: 13,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    cursor: busy ? 'default' : 'pointer',
                    opacity: phase === 'connecting' ? 0.7 : 1
                }}
            >
                {label}
            </button>
            {uploading ? (
                <button
                    type="button"
                    onClick={upload.cancelUpload}
                    style={{
                        border: `1px solid ${K.border}`,
                        background: K.surface,
                        color: K.text,
                        borderRadius: 8,
                        padding: '6px 10px',
                        fontSize: 12,
                        cursor: 'pointer'
                    }}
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

            {boardNote ? (
                <Popover
                    K={K}
                    tone="warn"
                    onClose={() => setBoardNote('')}
                >
                    <div>{boardNote}</div>
                </Popover>
            ) : null}

            {wrongBoard && wrongBoard.id !== seenBoard && quiet && !failed && !busy ? (
                <Popover
                    K={K}
                    tone="warn"
                    onClose={() => setSeenBoard(wrongBoard.id)}
                >
                    <div>
                        {`This looks like a ${wrongBoard.name}, but your project is for the ${activeBoard().name}.`}
                    </div>
                    {switchButton}
                </Popover>
            ) : null}

            {quiet && failed && errorOpen ? (
                <Popover
                    K={K}
                    tone="error"
                    onClose={() => setErrorOpen(false)}
                >
                    <div style={{fontWeight: 600}}>{friendly.text}</div>
                    {friendly.tip ? (
                        <div style={{marginTop: 6, color: K.sub}}>{friendly.tip}</div>
                    ) : null}
                    {switchButton}
                </Popover>
            ) : null}
        </div>
    );
};

export default UploadButton;
