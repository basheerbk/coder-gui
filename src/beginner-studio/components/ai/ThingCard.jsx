import React, {useEffect, useRef, useState} from 'react';

import {AI_LIMITS, thingNameProblem} from '../../domain/ai/aiKinds';
import {Button, ui} from '../cloud/wizardUi.jsx';

const NEED = AI_LIMITS.minExamples;

/** Ten boxes that fill up, one for each example it needs. */
const Boxes = ({K, count, live}) => (
    <span aria-hidden="true" style={{display: 'flex', gap: 4}}>
        {Array.from({length: NEED}, (_, i) => (
            <span
                key={i}
                style={{
                    flex: 1,
                    height: 10,
                    borderRadius: 4,
                    background: i < count ? (count >= NEED ? K.green : K.accent) : K.offSoft,
                    outline: live && i === count ? `2px solid ${K.red}` : 'none'
                }}
            />
        ))}
    </span>
);

/**
 * One thing the AI learns: its name (click to change it), how many examples it has and the way to record more.
 * @param {object} props.recording {got, target, wait} while this one is being recorded, else null
 * @param {boolean} props.next this is the one to teach now, so its button stands out
 */
const ThingCard = ({K, thing, things, one, count, recording, canRecord, next, startNamed, onRename, onRecord, onStop, onClear, onRemove}) => {
    const s = ui(K);
    const [name, setName] = useState(thing.name);
    const [error, setError] = useState('');
    const field = useRef(null);
    useEffect(() => {
        setName(thing.name);
        setError('');
    }, [thing.name]);
    useEffect(() => {
        if (startNamed && field.current) {
            field.current.focus();
            field.current.select();
        }
    }, []);
    const save = () => {
        const problem = thingNameProblem(name, things, thing.id);
        setError(problem || '');
        if (!problem && name.trim() !== thing.name) {
            onRename(name.trim());
        }
    };
    const onKey = e => {
        if (e.key === 'Enter') {
            e.target.blur();
        } else if (e.key === 'Escape') {
            setName(thing.name);
            setError('');
        }
    };
    const total = count + (recording ? recording.got : 0);
    const room = AI_LIMITS.maxExamples - count;
    const enough = count >= NEED;
    let status = enough ? `✓ ${count} examples` : `${count} of ${NEED} examples`;
    if (recording) {
        status = recording.wait ? `Get ready: ${recording.wait}` : `● Recording ${recording.got} of ${recording.target}`;
    }
    return (
        <li
            data-thing={thing.name}
            style={{
                border: `2px solid ${recording ? K.red : K.border}`,
                borderRadius: 16,
                background: K.panel,
                padding: 14,
                display: 'grid',
                gap: 12,
                alignContent: 'start',
                minWidth: 0
            }}
        >
            <div style={{display: 'flex', alignItems: 'center', gap: 4}}>
                <input
                    ref={field}
                    className="tb-thing-name"
                    aria-label={`Name of this ${one}`}
                    title="Click to change the name"
                    value={name}
                    maxLength={AI_LIMITS.nameMax}
                    onChange={e => {
                        setName(e.target.value);
                        setError('');
                    }}
                    onBlur={save}
                    onKeyDown={onKey}
                    style={{
                        flex: 1,
                        width: 0,
                        minWidth: 0,
                        boxSizing: 'border-box',
                        fontFamily: K.fontDisplay,
                        fontSize: 18,
                        fontWeight: 700,
                        color: K.text,
                        background: 'transparent',
                        borderRadius: 10,
                        padding: '6px 10px',
                        minHeight: 40
                    }}
                />
                {recording ? null : (
                    <button
                        type="button"
                        aria-label={`Remove “${thing.name}”`}
                        title="Remove it, with its examples"
                        onClick={onRemove}
                        style={{border: 'none', background: 'transparent', color: K.dim, width: 34, height: 36, fontSize: 20, lineHeight: 1, cursor: 'pointer', borderRadius: 8}}
                    >
                        {'×'}
                    </button>
                )}
            </div>
            {error ? <div role="alert" style={{fontSize: 14, color: K.red}}>{error}</div> : null}
            <div style={{display: 'grid', gap: 6}}>
                <Boxes K={K} count={total} live={Boolean(recording)} />
                <span role={recording ? 'status' : undefined} style={{fontSize: 14, fontWeight: 700, color: recording ? K.red : (enough ? K.green : K.dim)}}>
                    {status}
                </span>
            </div>
            <div style={{display: 'flex', alignItems: 'center', gap: 14, minHeight: 44}}>
                {recording ? <Button K={K} onClick={onStop}>Stop</Button> : (
                    <Button K={K} kind={next && canRecord ? 'primary' : 'secondary'} disabled={!canRecord || room <= 0} onClick={onRecord}>
                        {enough ? 'Record more' : 'Record'}
                    </Button>
                )}
                {count && !recording ? (
                    <button type="button" onClick={onClear} style={Object.assign({}, s.link, {fontSize: 14, textDecoration: 'none'})}>Start over</button>
                ) : null}
            </div>
        </li>
    );
};

export default ThingCard;
