import React, {useMemo} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {aiProblem} from '../../domain/ai/aiKinds';
import {aiPythonUploadProblem, usesAi} from '../../domain/ai/aiPython';
import {isEmptyProject, listProjects} from '../../domain/autosave';
import {hasCloud} from '../../domain/cloud';
import {canLeave} from '../../../iot/router';
import buttonStyle from '../shared/buttonStyle';

import AccountMenu from './AccountMenu.jsx';
import UndoButtons from './UndoButtons.jsx';
import UploadButton from './UploadButton.jsx';

/** Status dot on the IoT button (TinkerBit Cloud): set up, connecting after an upload, needs help, online or offline. */
const cloudLook = (K, cloud, live) => {
    if (!cloud) {
        return {dot: K.orange, title: 'Finish connecting your phone'};
    }
    const name = cloud.deviceName;
    if (live.stage === 'waiting') {
        return live.progress.problem && live.progress.problem !== 'timeout' ?
            {dot: K.red, title: `${name} cannot go online. Open to see why.`} :
            {dot: K.orange, blink: true, title: `${name} is going online`};
    }
    const status = live.device && live.device.id === cloud.deviceId ? live.device.status : null;
    if (status === 'online') {
        return {dot: K.green, title: `${name} is online`};
    }
    if (status === 'disabled') {
        return {dot: K.red, title: `${name} was turned off`};
    }
    return {dot: K.dim, title: status ? `${name} is offline` : name};
};

/** Status dot on the Edge AI button: none until it is used, orange while it still needs teaching, green when ready. */
const aiLook = (K, ai, connections, program) => {
    if (!ai || !ai.kind) {
        return {dot: null, title: 'Teach your board to recognise moves and moments'};
    }
    // A program that only follows a hand needs no examples.
    const problem = usesAi(program, ai) ? aiPythonUploadProblem(connections, program, ai) : aiProblem(ai, connections);
    return problem ? {dot: K.orange, title: problem} : {dot: K.green, title: 'The AI is ready to use in your program'};
};

/** One of the two steps of every project. The gold button sends it to the board. */
const Step = ({K, n, label, active, onClick}) => (
    <button
        type="button"
        className="tb-step"
        title={label}
        aria-current={active ? 'step' : undefined}
        onClick={onClick}
        style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            minHeight: 42,
            border: 'none',
            borderRadius: 999,
            background: active ? K.accent : 'transparent',
            color: active ? K.onAccent : K.sub,
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap'
        }}
    >
        <span
            aria-hidden="true"
            style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 15,
                background: active ? K.onAccent : K.line,
                color: active ? K.accent : K.sub
            }}
        >
            {n}
        </span>
        <span className="tb-step-label">{label}</span>
    </button>
);

/** IoT and Edge AI are extras: quiet, with a + until the project uses them. */
const Extra = ({K, label, name, title, used, dot, blink, active, onClick}) => (
    <button
        type="button"
        title={title}
        aria-label={name}
        aria-pressed={active}
        className="tb-extra"
        onClick={onClick}
        style={Object.assign(buttonStyle(K, active ? 'primary' : 'quiet', false, true), {boxShadow: 'none', minHeight: 40})}
    >
        {used && dot ? (
            <span
                aria-hidden="true"
                style={{
                    width: 9,
                    height: 9,
                    borderRadius: 5,
                    flexShrink: 0,
                    background: dot,
                    boxShadow: active ? `0 0 0 2px ${K.onAccent}` : 'none',
                    animation: blink ? 'tbDotBlink 1.2s ease-in-out infinite' : 'none'
                }}
            />
        ) : null}
        {used ? label : `+ ${label}`}
    </button>
);

const Logo = ({K}) => (
    <span
        aria-hidden="true"
        style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: K.accent,
            color: K.onAccent,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: K.fontDisplay,
            fontSize: 15,
            fontWeight: 700
        }}
    >
        {'TB'}
    </span>
);

const TopBar = () => {
    const studio = useStudio();
    const {view, setView, projectName, setProjectName, connections, program, setShowMyProjects, K, cloud, ai, setShowCloudSetup, user, projectId, account, openSaved} = studio;
    const cloudPart = hasCloud(connections);
    const {cloudLive, busy} = useUpload();
    const look = cloudLook(K, cloud, cloudLive);
    const smart = aiLook(K, ai, connections, program);
    const starting = view === 'start';
    const empty = isEmptyProject(studio);
    // On a new computer the account's projects arrive a moment later: the one used last is one click away.
    const last = useMemo(() => (starting && empty ? listProjects(user && user.email)[0] : null), [starting, empty, user, projectId, account.version]);

    // The Cloud page may hold an unsaved change.
    const go = then => () => {
        if (view === 'cloud' && !canLeave()) {
            return;
        }
        then();
    };
    const steps = [
        {id: 'build', label: 'Build'},
        {id: 'code', label: 'Code'}
    ];

    return (
        <header
            className={busy ? 'tb-bar tb-busy' : 'tb-bar'}
            style={{
                height: 64,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                background: K.panel,
                borderBottom: `2px solid ${K.ink}`
            }}
        >
            <button
                type="button"
                aria-label="Start page"
                title="Start page"
                onClick={go(() => setView('start'))}
                style={{border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, color: K.text}}
            >
                <Logo K={K} />
                {starting ? <span style={{fontFamily: K.fontDisplay, fontSize: 20, fontWeight: 700}}>{'TinkerBit'}</span> : null}
            </button>
            {starting ? <div style={{flex: 1}} /> : null}
            {starting && last ? (
                <button type="button" onClick={() => openSaved(last.id)} style={Object.assign(buttonStyle(K, 'secondary', false, true), {minHeight: 40, minWidth: 0})}>
                    <span style={{maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{`Open ${last.name}`}</span>
                </button>
            ) : null}
            {starting && !empty ? (
                <button type="button" onClick={() => setView('build')} style={Object.assign(buttonStyle(K, 'secondary', false, true), {minHeight: 40, minWidth: 0})}>
                    <span style={{maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{`Back to ${projectName.trim() || 'my project'}`}</span>
                </button>
            ) : null}
            <button
                type="button"
                className={starting ? null : 'tb-mine'}
                onClick={go(() => setShowMyProjects(true))}
                style={Object.assign(buttonStyle(K, 'quiet', false, true), {minHeight: 40})}
            >
                {'My projects'}
            </button>

            {starting && busy ? <UploadButton /> : null}
            {starting ? null : (
                <React.Fragment>
                    <input
                        className="tb-name"
                        value={projectName}
                        onChange={e => setProjectName(e.target.value)}
                        onBlur={() => projectName.trim() || setProjectName('My Project')}
                        maxLength={80}
                        aria-label="Project name"
                        title="Click to rename your project"
                        style={{
                            flexShrink: 10,
                            minWidth: 80,
                            height: 40,
                            background: 'transparent',
                            borderRadius: 10,
                            color: K.text,
                            padding: '0 8px',
                            fontFamily: K.fontDisplay,
                            fontSize: 18,
                            fontWeight: 700,
                            textOverflow: 'ellipsis'
                        }}
                    />
                    <nav aria-label="Steps" style={{display: 'flex', alignItems: 'center', margin: '0 auto'}}>
                        {steps.map((step, i) => (
                            <React.Fragment key={step.id}>
                                {i ? <span aria-hidden="true" className="tb-dash" style={{width: 22, height: 2, background: K.border}} /> : null}
                                <Step
                                    K={K}
                                    n={i + 1}
                                    label={step.label}
                                    active={view === step.id}
                                    onClick={go(() => setView(step.id))}
                                />
                            </React.Fragment>
                        ))}
                    </nav>
                    <UndoButtons />
                    <Extra
                        K={K}
                        label="IoT"
                        name={cloudPart ? `IoT: ${look.title}` : 'IoT: add it to this project'}
                        title={cloudPart ? look.title : 'Send readings to your phone and control your board from it'}
                        used={cloudPart}
                        dot={look.dot}
                        blink={look.blink}
                        active={view === 'cloud'}
                        onClick={() => (cloudPart ? setView('cloud') : setShowCloudSetup(true))}
                    />
                    <Extra
                        K={K}
                        label="Edge AI"
                        name={`Edge AI: ${smart.title}`}
                        title={smart.title}
                        used={Boolean(smart.dot)}
                        dot={smart.dot}
                        active={view === 'ai'}
                        onClick={go(() => setView('ai'))}
                    />
                    <UploadButton />
                </React.Fragment>
            )}
            <AccountMenu />
        </header>
    );
};

export default TopBar;
