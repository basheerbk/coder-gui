import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {friendlyUpload} from '../../domain/friendlyUpload';
import {cables, onBoard as ownParts, programSentence} from '../../domain/guide';
import SerialMonitorPanel from '../code/SerialMonitorPanel.jsx';
import buttonStyle from '../shared/buttonStyle';

const Item = ({K, n, title, state, children}) => (
    <li
        aria-current={state === 'now' ? 'step' : undefined}
        style={{
            display: 'flex',
            gap: 14,
            background: K.panel,
            border: state === 'now' ? `2px solid ${K.ink}` : `1.5px solid ${K.border}`,
            boxShadow: state === 'now' ? K.shadow : 'none',
            borderRadius: 18,
            padding: '16px 18px'
        }}
    >
        <span
            aria-hidden="true"
            style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                background: state === 'done' ? K.green : (state === 'now' ? K.accent : K.line),
                color: state === 'later' ? K.sub : K.onAccent
            }}
        >
            {state === 'done' ? '✓' : n}
        </span>
        <div style={{flex: 1, minWidth: 0}}>
            <h2 style={{margin: '2px 0 0', fontFamily: K.fontDisplay, fontSize: 19, fontWeight: 700, color: state === 'later' ? K.dim : K.text}}>
                {title}
            </h2>
            {children}
        </div>
    </li>
);

const first = text => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** The third step: connect the board, send the program, try it. What the board says is next to it. */
const RunView = () => {
    const {K, connections, program, ai, setView} = useStudio();
    const upload = useUpload();
    const {connected, phase, busy, progress, onBoard} = upload;
    const cannot = upload.supported === false;
    const failed = phase === 'error' && !cannot;
    const friendly = friendlyUpload(upload);
    const ready = program.length > 0;
    const wires = cables(connections);
    const own = ownParts(connections);
    const sentence = programSentence(program, connections, ai);
    const words = {margin: '6px 0 0', fontSize: 15, lineHeight: 1.5, color: K.sub};
    const stateOf = (done, now) => (done ? 'done' : (now ? 'now' : 'later'));
    const sending = phase === 'uploading';
    const trouble = failed ? (
        <div role="alert" style={{marginTop: 12, padding: '10px 14px', borderRadius: 12, border: `1.5px solid ${K.red}`, background: K.redSoft, color: K.text, fontSize: 15, lineHeight: 1.5}}>
            <b>{friendly.text}</b>
            {friendly.tip ? <div>{friendly.tip}</div> : null}
        </div>
    ) : null;

    return (
        <main aria-label="Run" style={{flex: 1, minHeight: 0, display: 'flex', background: K.bg}}>
            <div style={{flex: 1, minWidth: 0, overflowY: 'auto', padding: '24px 28px 36px'}}>
                <ol style={{listStyle: 'none', margin: '0 auto', padding: 0, maxWidth: 680, display: 'grid', gap: 14}}>
                    <Item K={K} n={1} title="Connect your board" state={stateOf(connected, !onBoard)}>
                        <p style={words}>
                            {connected ? 'Your board is connected.' : null}
                            {cannot ? 'This browser cannot talk to your board. Open Studio in Chrome or Edge on a computer. ' +
                                'To take your project along, open My projects and save it to a file.' : null}
                            {connected || cannot ? null :
                                'Plug it into this computer with the USB cable. Then click the button and pick your board in the list that pops up.'}
                        </p>
                        {connected ? null : trouble}
                        {connected || cannot ? null : (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={upload.connectBoard}
                                style={Object.assign(buttonStyle(K, 'primary', busy), {marginTop: 12})}
                            >
                                {phase === 'connecting' ? 'Connecting…' : 'Connect'}
                            </button>
                        )}
                    </Item>
                    <Item K={K} n={2} title="Send your program" state={stateOf(onBoard, connected)}>
                        <p style={words}>
                            {onBoard ? 'The program on the screen is on your board. It stays there without the computer.' : null}
                            {onBoard || ready ? null : 'Your program is still empty. Add a block first.'}
                            {!onBoard && ready ? 'This puts your blocks on the board. It takes a few seconds.' : null}
                        </p>
                        {sending ? (
                            <div
                                role="progressbar"
                                aria-label="Upload"
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={progress || 0}
                                style={{height: 12, borderRadius: 6, background: K.line, marginTop: 12, overflow: 'hidden'}}
                            >
                                <div style={{width: `${Math.max(4, progress || 0)}%`, height: '100%', background: K.accent, borderRadius: 6}} />
                            </div>
                        ) : null}
                        {connected ? trouble : null}
                        {connected && !onBoard && !sending ? (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={ready ? upload.handleUpload : () => setView('code')}
                                style={Object.assign(buttonStyle(K, 'primary', busy), {marginTop: 12})}
                            >
                                {ready ? (failed ? 'Try again' : 'Send it') : 'Go to Code'}
                            </button>
                        ) : null}
                    </Item>
                    <Item K={K} n={3} title="Try it out" state={stateOf(false, onBoard)}>
                        {sentence ? <p style={Object.assign({}, words, {fontSize: 17, color: onBoard ? K.text : K.dim})}>{first(sentence)}</p> : null}
                        <details style={{marginTop: 10, fontSize: 15, color: K.sub}}>
                            <summary style={{cursor: 'pointer', fontWeight: 700, color: K.accent, minHeight: 28}}>{'Nothing happens?'}</summary>
                            <ul style={{margin: '6px 0 0', paddingLeft: 20, lineHeight: 1.6}}>
                                {wires.map(w => <li key={w.id}>{`Is the ${w.name} plugged into ${w.jack}, until it clicks?`}</li>)}
                                {own.map(o => <li key={o.name}>{`The ${o.name} is ${o.spot} on the board itself.`}</li>)}
                                <li>{'Press RESET on the board once. The program starts again.'}</li>
                                <li>{'Click Start in Board messages to see what your board says.'}</li>
                            </ul>
                        </details>
                    </Item>
                </ol>
            </div>
            <aside
                className="tb-messages"
                style={{flexShrink: 0, borderLeft: `1.5px solid ${K.border}`, display: 'flex', flexDirection: 'column', minHeight: 0}}
            >
                <SerialMonitorPanel connected={connected} busy={busy} fill />
            </aside>
        </main>
    );
};

export default RunView;
