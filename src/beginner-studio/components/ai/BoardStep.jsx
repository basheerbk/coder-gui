import React, {useEffect, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {AI_KINDS, kindProblem, sensorInputs} from '../../domain/ai/aiKinds';
import {GET_READY, SEND, friendlyUpload} from '../../domain/friendlyUpload';
import {cables} from '../../domain/guide';
import {moduleById} from '../../domain/modules';
import {usualJack} from '../../domain/ports';
import {Button, Note, ui} from '../cloud/wizardUi.jsx';
import PartPicture from '../shared/PartPicture.jsx';

// The recorder says hello every 2 s, so this long after sending it the board should have answered.
const FIRST_HELLO_MS = 6000;

/** The parts this AI learns from, with their jacks. */
const Plugs = ({K, kind, connections}) => {
    const ids = kind === 'motion' ?
        connections.filter(c => c.moduleId === 'mpu6050').map(c => c.id) :
        sensorInputs(connections).map(i => i.conn.id);
    return (
        <ul style={{listStyle: 'none', margin: '0 0 14px', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 20px'}}>
            {cables(connections).filter(w => ids.indexOf(w.id) !== -1).map(w => (
                <li key={w.id} style={{display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, fontWeight: 600, color: K.text}}>
                    <PartPicture id={w.moduleId} width={44} height={32} />
                    {w.name}
                    <span style={{fontSize: 14, fontWeight: 700, background: K.greenSoft, color: K.greenText, borderRadius: 8, padding: '4px 9px'}}>{w.jack}</span>
                </li>
            ))}
        </ul>
    );
};

const Working = ({K, text, percent}) => (
    <div role="status">
        <div style={{fontSize: 15, fontWeight: 600, color: K.text, marginBottom: 8}}>{text}</div>
        <div style={{height: 10, borderRadius: 5, background: K.offSoft, overflow: 'hidden', maxWidth: 420}}>
            <div style={{height: '100%', width: `${Math.max(4, Math.min(100, percent || 0))}%`, background: K.accent, transition: 'width .2s'}} />
        </div>
    </div>
);

/**
 * Edge AI, step 1: one button connects the board and puts the recorder on it, which sends Studio what the sensors feel.
 * @param {string} props.board what the recorder hook hears: off | waiting | silent | other | no_sensor | ready
 */
const BoardStep = ({kind, board, onPlugIn}) => {
    const {K, connections, setView} = useStudio();
    const upload = useUpload();
    const s = ui(K);
    const {phase, prepare} = upload;
    const [starting, setStarting] = useState(false);
    useEffect(() => {
        prepare();
    }, [prepare]);
    useEffect(() => {
        if (!upload.teaching || phase !== 'success') {
            setStarting(false);
            return undefined;
        }
        setStarting(true);
        const timer = setTimeout(() => setStarting(false), FIRST_HELLO_MS);
        return () => clearTimeout(timer);
    }, [upload.teaching, phase]);

    const missing = kindProblem(kind, connections);
    if (missing) {
        return (
            <Note
                K={K}
                tone="orange"
                title={missing}
                actions={kind === 'motion' ?
                    <Button K={K} kind="primary" onClick={onPlugIn}>Plug it in for me</Button> :
                    <Button K={K} kind="primary" onClick={() => setView('build')}>Open Build</Button>}
            />
        );
    }
    if (!upload.supported) {
        return <Note K={K} tone="orange" title="Teaching the AI needs Chrome or Edge on a computer." />;
    }
    if (upload.busy) {
        return upload.update.phase === 'installing' ?
            <Working K={K} text="Getting your board ready. Keep the USB cable in." percent={upload.update.progress} /> :
            <Working K={K} text={friendlyUpload(upload).text} percent={upload.progress} />;
    }
    if (board === 'ready') {
        return (
            <div style={Object.assign({}, s.lead, {margin: 0})}>
                {`Your own program is off the board while you teach. “${SEND}” brings it back.`}
            </div>
        );
    }
    if (board === 'no_sensor') {
        return (
            <Note K={K} tone="red" title="The board cannot find the motion sensor">
                {`Push its cable all the way into ${usualJack(moduleById('mpu6050'))}. The board looks again every few seconds.`}
            </Note>
        );
    }
    if (starting) {
        return <Working K={K} text="Almost there: the board is starting…" percent={95} />;
    }

    const failed = upload.teaching && (phase === 'error' || upload.readyFailed);
    const friendly = friendlyUpload(upload.readyFailed ? Object.assign({}, upload, {phase: 'error'}) : upload);
    const needsUpdate = failed && (friendly.ready || upload.readyFailed);
    return (
        <div>
            <Plugs K={K} kind={kind} connections={connections} />
            {failed ? (
                <div role="alert" style={{fontSize: 15, color: K.text, lineHeight: 1.5, marginBottom: 14}}>
                    <b>{friendly.text}</b>
                    {friendly.tip ? <div style={{color: K.sub}}>{friendly.tip}</div> : null}
                </div>
            ) : null}
            {!failed && !upload.connected ? (
                <p style={s.lead}>
                    {'Plug in the USB cable too. If Chrome shows a list, choose the one that starts with '}
                    <b style={{color: K.text}}>{'USB JTAG'}</b>
                    {'.'}
                </p>
            ) : null}
            {!failed && upload.connected ? (
                <p style={s.lead}>
                    {board === 'other' ? 'Your parts have changed, so the board has to get ready again.' :
                        `The board stops your program while it learns ${AI_KINDS.find(k => k.id === kind).one}s. It is safe here in Studio.`}
                </p>
            ) : null}
            {needsUpdate ? (
                <Button K={K} kind="primary" onClick={upload.getReady}>{upload.readyFailed ? 'Try again' : GET_READY}</Button>
            ) : (
                <Button K={K} kind="primary" onClick={() => upload.uploadRecorder(kind)}>
                    {failed ? 'Try again' : (upload.connected ? 'Start teaching' : 'Connect my board')}
                </Button>
            )}
        </div>
    );
};

export default BoardStep;
