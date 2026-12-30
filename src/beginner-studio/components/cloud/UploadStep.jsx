import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {GET_READY, SEND, friendlyUpload} from '../../domain/friendlyUpload';

import {GOES_ON, HOLD_BOOT, needsBoot} from '../../micropython/holdBoot';

import {Button, Footer, Note, Spacer, ui} from './wizardUi.jsx';

/**
 * Plug in and upload without leaving the wizard. Uses the same upload as the top-bar button,
 * so closing the wizard mid-upload does not stop it.
 * @param {object} props.w wizard state and actions from CloudWizard
 */
const UploadStep = ({w}) => {
    const {K} = useStudio();
    const upload = useUpload();
    const s = ui(K);
    const friendly = friendlyUpload(upload);
    const {phase, connected, busy, update} = upload;
    const installing = update.phase === 'installing';
    const boot = needsBoot(update);
    const uploading = phase === 'uploading';
    const working = uploading || installing;
    const pct = Math.max(4, (installing ? update.progress : upload.progress) || 0);
    const failed = phase === 'error' && !working;

    let body;
    if (!upload.supported) {
        body = <Note K={K} tone="red" title="Uploading needs Chrome or Edge on a computer" />;
    } else if (working) {
        body = (
            <div role="status" aria-live="polite">
                <div style={{fontSize: 15, color: K.text, fontWeight: 600, marginBottom: 8}}>{boot ? HOLD_BOOT : (installing ? 'Getting your board ready…' : friendly.text)}</div>
                <div style={{height: 10, borderRadius: 5, background: K.surface, overflow: 'hidden'}}>
                    <div style={{width: `${pct}%`, height: '100%', background: K.accent, transition: 'width 0.3s'}} />
                </div>
                <div style={Object.assign({}, s.small, {marginTop: 6})}>
                    {boot ? GOES_ON : 'Keep the USB cable in. This can take up to a minute.'}
                </div>
            </div>
        );
    } else {
        body = (
            <div style={{display: 'flex', gap: 12, alignItems: 'center'}}>
                <div
                    aria-hidden="true"
                    style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        flexShrink: 0,
                        background: connected ? `${K.green}22` : K.surface,
                        color: connected ? K.green : K.sub,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 20,
                        fontWeight: 800
                    }}
                >
                    {connected ? '✓' : (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M9 2v4M15 2v4M7 6h10v5a5 5 0 0 1-10 0V6zM12 16v6" />
                        </svg>
                    )}
                </div>
                <div style={{fontSize: 14, color: K.sub, lineHeight: 1.5}}>
                    {connected ?
                        'Your board is connected.' :
                        'Plug your board into this computer with the USB cable. If Chrome shows a list, choose the one that starts with USB JTAG.'}
                </div>
            </div>
        );
    }

    let action = (
        <Button K={K} kind="primary" disabled={busy} onClick={upload.handleUpload}>
            {phase === 'connecting' ? 'Choose your board…' : (failed ? 'Try again' : SEND)}
        </Button>
    );
    if (failed && (friendly.ready || upload.readyFailed)) {
        action = (
            <Button K={K} kind="primary" disabled={busy} onClick={upload.getReady}>
                {upload.readyFailed ? 'Try again' : GET_READY}
            </Button>
        );
    }

    return (
        <div>
            <h3 style={s.title}>Put it on your board</h3>
            <p style={s.lead}>The program, your WiFi and the board's Cloud key go onto “{w.boardName}”.</p>
            {body}
            {failed ? (
                <Note K={K} tone="red" title={friendly.text}>{friendly.tip || null}</Note>
            ) : null}
            {upload.cloudNote ? <Note K={K} tone="red" title={upload.cloudNote} /> : null}
            <Footer>
                <Button K={K} disabled={busy} onClick={w.back}>Back</Button>
                <Spacer />
                {uploading ? (
                    <Button K={K} onClick={upload.cancelUpload}>Cancel</Button>
                ) : null}
                {!working && upload.supported ? action : null}
            </Footer>
            {!working ? (
                <div style={{marginTop: 10, textAlign: 'right'}}>
                    <button type="button" style={s.link} onClick={w.close}>I will do this later</button>
                </div>
            ) : null}
        </div>
    );
};

export default UploadStep;
