import React, {useEffect, useMemo, useState} from 'react';

import {useCamera} from '../../context/CameraContext.jsx';
import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {
    AI_LIMITS,
    aiProblem,
    aiSignature,
    countsFor,
    featureCount,
    isTaught,
    kindById,
    kindProblem,
    nextThingName,
    sensorInputs,
    thingWord
} from '../../domain/ai/aiKinds';
import {usesAi} from '../../domain/ai/aiPython';
import {checkModel, classify, trainModel} from '../../domain/ai/knn';
import {lookOf} from '../../domain/ai/looks';
import {hasCloud} from '../../domain/cloud';
import {moduleById} from '../../domain/modules';
import {pickPortForModule} from '../../domain/ports';
import useAiRecorder from '../../hooks/useAiRecorder';
import useCameraTeacher from '../../hooks/useCameraTeacher';
import {Button, Note, ui} from '../cloud/wizardUi.jsx';

import BoardStep from './BoardStep.jsx';
import CameraStep from './CameraStep.jsx';
import KindPicker from './KindPicker.jsx';
import KnownStep from './KnownStep.jsx';
import LookPicker from './LookPicker.jsx';
import ThingCard from './ThingCard.jsx';
import TryStep, {FollowRow, NOTHING, UNSURE} from './TryStep.jsx';

// A move's answer stays on screen this long before "Nothing" comes back.
const ANSWER_MS = 2500;
const NOTICE_MS = 8000;

/** One of the three steps. The one to do now has the strong outline; a done one has a tick. */
const Step = ({K, n, title, now, done, children}) => (
    <section
        aria-label={title}
        aria-current={now ? 'step' : undefined}
        style={{
            background: K.panel,
            border: now ? `2px solid ${K.ink}` : `1.5px solid ${K.border}`,
            boxShadow: now ? K.shadow : 'none',
            borderRadius: 18,
            padding: '16px 18px'
        }}
    >
        <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
            <span
                aria-hidden="true"
                style={{
                    flex: 'none',
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    background: done ? K.green : (now ? K.accent : K.surface),
                    color: done || now ? K.onAccent : K.dim,
                    fontFamily: K.fontDisplay,
                    fontSize: 15,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                {done ? '✓' : n}
            </span>
            <h3 style={{fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700, margin: 0, color: now || done ? K.text : K.dim}}>{title}</h3>
        </div>
        {children ? <div style={{marginTop: 12}}>{children}</div> : null}
    </section>
);

/** How hard the sensor is moving, with the line a move has to cross. */
const MoveMeter = ({K, level}) => (
    <div style={{maxWidth: 420, marginBottom: 14}}>
        <div style={{display: 'flex', justifyContent: 'space-between', fontSize: 14, color: K.dim, marginBottom: 4}}>
            <span>Still</span>
            <span>A move starts at the line</span>
        </div>
        <div
            role="meter"
            aria-label="How much the sensor is moving"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={level}
            style={{position: 'relative', height: 12, borderRadius: 6, background: K.offSoft, overflow: 'hidden'}}
        >
            <div style={{height: '100%', width: `${level}%`, background: level >= 50 ? K.green : K.accent, transition: 'width 0.15s'}} />
            <div style={{position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: K.text, opacity: 0.6}} />
        </div>
    </div>
);

// Time to step back and lift the arms after the click.
const BODY_WAIT = 3;

const HOW = {
    motion: `Press Record, then do the move ${AI_LIMITS.takeSize} times. Hold the sensor still for a moment after each one.`,
    sensors: `Set the moment up, then press Record. It takes ${AI_LIMITS.takeSize} examples, one every second.`,
    any: `Hold it in front of the camera, press Record and move it around a little. It takes ${AI_LIMITS.takeSize} pictures in 3 seconds.`,
    hand: `Make the sign with one hand, press Record with the other, and move the hand around a little. It takes ${AI_LIMITS.takeSize} pictures in 3 seconds.`,
    body: `Press Record, then do the pose: you have ${BODY_WAIT} seconds. Hold it and move a little while it takes ${AI_LIMITS.takeSize} pictures.`
};

const short = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);

const LiveValues = ({K, inputs, f}) => (
    <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14}}>
        {inputs.map((input, i) => (
            <span key={input.name} style={{fontSize: 14, background: K.lilac, borderRadius: 999, padding: '5px 12px', color: K.sub}}>
                {`${input.label}: `}
                <b style={{color: K.text}}>{f ? short(f[i]) : '…'}</b>
            </span>
        ))}
    </div>
);

/**
 * The Edge AI page. It asks one thing first, what to learn; then the board, the examples and trying it follow as three
 * steps. Examples are recorded on the student's own board and stay in the project.
 */
const AiPage = () => {
    const {
        K, ai, connections, program, undo,
        setAiKind, addAiThing, renameAiThing, removeAiThing, clearAiThing, clearAiExamples, addAiTake, setAiBusy,
        selectModule, connectToPort, setView
    } = useStudio();
    const upload = useUpload();
    const s = ui(K);

    const kind = ai && ai.kind;
    const kindInfo = kindById(kind);
    const look = lookOf(ai);
    const taught = isTaught(ai);
    const one = thingWord(ai);
    const things = (ai && ai.things) || [];
    const counts = countsFor(ai);
    const sig = kind ? aiSignature(kind, connections, look && look.id) : '';
    const count = kind ? featureCount(kind, connections, look && look.id) : 0;
    const partsProblem = kind ? kindProblem(kind, connections) : null;
    const stale = Boolean(ai && ai.samples.length && ai.sig !== sig);
    const inputs = kind === 'sensors' ? sensorInputs(connections) : [];

    // The question on the screen: 'kind', 'look' (what the camera looks for), or false.
    const [picking, setPicking] = useState(false);
    const [notice, setNotice] = useState('');
    const [now, setNow] = useState(Date.now());
    // A thing added here gets the cursor in its name.
    const [added, setAdded] = useState(false);

    const camera = kind === 'camera';
    const boardRecorder = useAiRecorder({
        active: Boolean(kind) && !camera && !partsProblem && upload.connected && !upload.busy,
        kind,
        sig,
        count,
        onTake: (thingId, examples) => addAiTake(thingId, examples, sig),
        setBusy: setAiBusy
    });
    const {answer: cameraAnswer} = useCamera();
    const cameraTeacher = useCameraTeacher({
        wait: look && look.id === 'body' ? BODY_WAIT : 0,
        onTake: (thingId, examples) => addAiTake(thingId, examples, sig),
        setBusy: setAiBusy
    });
    const recorder = camera ? cameraTeacher : boardRecorder;
    const {board, recording} = recorder;
    // The camera works without the board, so an upload does not stop it.
    const boardReady = board === 'ready' && (camera || !upload.busy);

    useEffect(() => {
        if (!notice) {
            return undefined;
        }
        const timer = setTimeout(() => setNotice(''), NOTICE_MS);
        return () => clearTimeout(timer);
    }, [notice]);

    // Lets a move's answer fade back to "Nothing".
    useEffect(() => {
        if (kind !== 'motion') {
            return undefined;
        }
        const timer = setInterval(() => setNow(Date.now()), 500);
        return () => clearInterval(timer);
    }, [kind]);

    const usable = !stale && ai ? ai : null;
    const model = useMemo(() => (usable ? trainModel(usable) : null), [usable]);
    const ready = !stale && !aiProblem(ai, connections);
    const check = useMemo(() => (ready && taught ? checkModel(ai) : null), [ai, ready, taught]);
    const canTry = taught ?
        Boolean(model) && things.filter(t => counts[t.id] > 0).length >= AI_LIMITS.minThings :
        things.length > 0;

    const withUndo = (change, text) => {
        change();
        setNotice(text);
    };

    /** Puts the motion sensor in its jack. False when no jack is free. */
    const plugIn = () => {
        const used = {};
        connections.forEach(c => {
            used[c.portId] = true;
        });
        const port = pickPortForModule(moduleById('mpu6050'), used, hasCloud(connections));
        if (!port) {
            return false;
        }
        selectModule('mpu6050');
        connectToPort(port);
        return true;
    };

    const pick = (id, lookId) => {
        if (id === 'camera' && !lookId) {
            setPicking('look');
            return;
        }
        setPicking(false);
        if (id !== kind || (lookId && lookId !== look.id)) {
            const had = Boolean(ai && ai.samples.length);
            setAiKind(id, lookId);
            setNotice(had ? 'Switched, so the old examples were cleared.' : '');
        }
        if (id === 'motion' && kindProblem(id, connections)) {
            plugIn();
        }
    };

    let answer = null;
    if (camera) {
        if (canTry && boardReady && !recording && cameraAnswer) {
            const thing = things.find(t => t.id === cameraAnswer);
            answer = thing ? thing.name : (cameraAnswer === 'nothing' && look.nothing) || UNSURE;
        }
    } else if (canTry && boardReady && !recording && recorder.latest && (kind !== 'motion' || now - recorder.latest.at < ANSWER_MS)) {
        const result = classify(model, recorder.latest.f);
        answer = result.unsure ? UNSURE : result.thing.name;
    }
    if (!answer && kind === 'motion') {
        answer = NOTHING;
    }

    const choosing = !kind || picking;
    const next = things.find(t => counts[t.id] < AI_LIMITS.minExamples);
    // The step to do now. A board is only needed while something is missing.
    const follows = camera && !things.length && usesAi(program, ai);
    const step = ready || (follows && boardReady) ? 3 : (boardReady ? 2 : 1);

    let body;
    if (picking === 'look') {
        body = <LookPicker look={look && look.id} onPick={id => pick('camera', id)} />;
    } else if (choosing) {
        body = <KindPicker kind={kind} onPick={id => pick(id)} />;
    } else {
        body = (
            <div style={{display: 'grid', gap: 16}}>
                {camera ? (
                    <Step K={K} n={1} title={boardReady ? 'Your camera is on' : 'Turn on your camera'} now={step === 1} done={boardReady}>
                        <CameraStep />
                    </Step>
                ) : (
                    <Step K={K} n={1} title={boardReady ? 'Your board is ready to learn' : 'Get your board ready'} now={step === 1} done={boardReady}>
                        <BoardStep kind={kind} board={board} onPlugIn={() => plugIn() || setView('build')} />
                    </Step>
                )}
                {taught ? null : (
                    <Step K={K} n={2} title="Pick what it should look for" now={step === 2} done={ready}>
                        <KnownStep look={look} things={things} />
                    </Step>
                )}
                {taught ? <Step K={K} n={2} title="Show it examples" now={step === 2} done={ready}>
                    {stale ? (
                        <Note
                            K={K}
                            tone="orange"
                            title="Your parts changed since you recorded"
                            actions={<Button K={K} kind="primary" onClick={() => withUndo(clearAiExamples, 'Old examples cleared.')}>Clear the old examples</Button>}
                        >
                            The old examples were made with other parts, so they no longer fit. Clear them and record again.
                        </Note>
                    ) : (
                        <React.Fragment>
                            <p style={s.lead}>
                                {HOW[camera ? look.id : kind]}
                            </p>
                            {boardReady && kind === 'motion' ? <MoveMeter K={K} level={recorder.level} /> : null}
                            {boardReady && kind === 'sensors' ? <LiveValues K={K} inputs={inputs} f={recorder.latest && recorder.latest.f} /> : null}
                            <ul style={{listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12}}>
                                {things.map((t, i) => (
                                    <ThingCard
                                        key={t.id}
                                        K={K}
                                        thing={t}
                                        things={things}
                                        one={one}
                                        count={counts[t.id]}
                                        recording={recording && recording.thing === t.id ? recording : null}
                                        canRecord={boardReady && !recording}
                                        next={Boolean(next) && next.id === t.id}
                                        startNamed={added && i === things.length - 1}
                                        onRename={name => renameAiThing(t.id, name)}
                                        onRecord={() => {
                                            setNotice('');
                                            recorder.record(t.id, AI_LIMITS.maxExamples - counts[t.id]);
                                        }}
                                        onStop={recorder.stop}
                                        onClear={() => withUndo(() => clearAiThing(t.id), `Cleared the examples of “${t.name}”.`)}
                                        onRemove={() => withUndo(() => removeAiThing(t.id), `Removed “${t.name}”.`)}
                                    />
                                ))}
                                {things.length < AI_LIMITS.maxThings && !recording ? (
                                    <li style={{display: 'flex'}}>
                                        <button
                                            type="button"
                                            className="tb-paper"
                                            onClick={() => {
                                                setNotice('');
                                                setAdded(true);
                                                addAiThing(nextThingName(kind, things, look && look.id));
                                            }}
                                            style={{
                                                flex: 1,
                                                minHeight: 64,
                                                border: `2px dashed ${K.border}`,
                                                borderRadius: 16,
                                                background: K.panel,
                                                color: K.accent,
                                                fontFamily: 'inherit',
                                                fontSize: 15,
                                                fontWeight: 700,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            {`+ Add a ${one}`}
                                        </button>
                                    </li>
                                ) : null}
                            </ul>
                            {things.length < AI_LIMITS.minThings ? (
                                <Note K={K} tone="blue" title={`It needs at least ${AI_LIMITS.minThings} ${one}s to tell apart.`} />
                            ) : null}
                        </React.Fragment>
                    )}
                </Step> : null}
                <Step K={K} n={3} title="Try it and use it" now={step === 3}>
                    {canTry ? (
                        <TryStep kind={kind} one={one} look={look} things={things} check={check} answer={answer} live={boardReady && !recording} ready={ready} />
                    ) : (look && look.place ? <FollowRow look={look} /> : null)}
                </Step>
            </div>
        );
    }

    let title = 'What should your board learn?';
    let lead = 'You show it examples, and it learns to tell them apart. This is Edge AI: it runs on your board or laptop, not on the internet.';
    // The way to another answer, or back.
    let other = null;
    if (picking === 'look') {
        title = 'What should the camera look for?';
        lead = 'Your laptop does the looking, not the internet. The pictures stay on this computer.';
        other = camera ? ['Use motion or sensors instead', 'kind'] : ['Go back', kind ? 'kind' : false];
    } else if (!choosing) {
        title = `Edge AI: ${(look || kindInfo).label}`;
        lead = (look || kindInfo).blurb;
        other = ['Change', camera ? 'look' : 'kind'];
    } else if (kind) {
        other = ['Go back', false];
    }

    return (
        <main aria-label="Edge AI" style={{flex: 1, minHeight: 0, overflow: 'auto', background: K.canvas}}>
            <div style={{maxWidth: 940, margin: '0 auto', padding: '28px 20px 48px'}}>
                <h2 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 30, fontWeight: 700, letterSpacing: '-0.01em', color: K.text}}>
                    {title}
                </h2>
                <div style={{fontSize: 16, color: K.sub, margin: '4px 0 20px', display: 'flex', flexWrap: 'wrap', gap: '0 12px', alignItems: 'baseline'}}>
                    {lead}
                    {other && !recording ? (
                        <button type="button" onClick={() => setPicking(other[1])} style={Object.assign({}, s.link, {fontSize: 15, textDecoration: 'none'})}>
                            {other[0]}
                        </button>
                    ) : null}
                    {picking === 'look' && camera ? (
                        <button type="button" onClick={() => setPicking(false)} style={Object.assign({}, s.link, {fontSize: 15, textDecoration: 'none'})}>
                            {'Go back'}
                        </button>
                    ) : null}
                </div>
                {notice ? (
                    <div style={{margin: '-8px 0 16px'}}>
                        <Note
                            K={K}
                            tone="blue"
                            title={notice}
                            actions={<Button K={K} onClick={() => {
                                undo();
                                setNotice('');
                            }}
                            >Undo</Button>}
                        />
                    </div>
                ) : null}
                {body}
            </div>
        </main>
    );
};

/** Mounts the page only while it is open, so it listens to the board then. */
const AiView = () => {
    const {view} = useStudio();
    if (view !== 'ai') {
        return null;
    }
    return <AiPage />;
};

export default AiView;
