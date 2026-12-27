import React, {useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {AI_LIMITS, thingNameProblem} from '../../domain/ai/aiKinds';
import {MAX_KNOWN} from '../../domain/ai/looks';
import {COMMON} from '../../domain/ai/objects';
import {Button, ui} from '../cloud/wizardUi.jsx';

const chipStyle = (K, on) => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    padding: '0 16px',
    borderRadius: 999,
    border: `2px solid ${on ? K.ink : K.border}`,
    background: on ? K.gold : K.panel,
    color: on ? K.onGold : K.text,
    fontFamily: 'inherit',
    fontSize: 16,
    fontWeight: 700
});

/** What a look knows by itself: click the ones that count. */
const Chips = ({look, things, onToggle}) => {
    const {K} = useStudio();
    const s = ui(K);
    const has = id => things.some(t => t.id === id);
    const long = look.id === 'objects';
    const [all, setAll] = useState(false);
    const shown = look.known.filter(k => !long || all || COMMON.indexOf(k.id) !== -1 || has(k.id));
    const full = things.length >= MAX_KNOWN;
    return (
        <React.Fragment>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 10}}>
                {shown.map(k => (
                    <button
                        key={k.id}
                        type="button"
                        className="tb-paper"
                        aria-pressed={has(k.id)}
                        disabled={full && !has(k.id)}
                        onClick={() => onToggle(k.id)}
                        style={Object.assign(chipStyle(K, has(k.id)), {
                            cursor: full && !has(k.id) ? 'default' : 'pointer',
                            opacity: full && !has(k.id) ? 0.5 : 1
                        })}
                    >
                        {k.swatch ? (
                            <span aria-hidden="true" style={{width: 18, height: 18, borderRadius: 9, background: k.swatch, border: '2px solid #fff', boxSizing: 'border-box'}} />
                        ) : null}
                        {k.name}
                    </button>
                ))}
            </div>
            {long ? (
                <button type="button" onClick={() => setAll(!all)} style={Object.assign({}, s.link, {fontSize: 15, textDecoration: 'none', marginTop: 14})}>
                    {all ? 'Show fewer' : `Show all ${look.known.length}`}
                </button>
            ) : null}
            {full ? <p style={Object.assign({}, s.lead, {margin: '12px 0 0'})}>{`That is the most it can look for at once: ${MAX_KNOWN}.`}</p> : null}
        </React.Fragment>
    );
};

/** The words the camera should read. */
const Words = ({things, onAdd, onRemove}) => {
    const {K} = useStudio();
    const [word, setWord] = useState('');
    const [error, setError] = useState('');
    const full = things.length >= MAX_KNOWN;
    const add = e => {
        e.preventDefault();
        const text = word.trim();
        const problem = /^[A-Za-z0-9 ]*$/.test(text) ? thingNameProblem(text, things) : 'Use English letters and numbers only.';
        setError(problem || '');
        if (!problem) {
            onAdd(text);
            setWord('');
        }
    };
    return (
        <React.Fragment>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 10}}>
                {things.map(t => (
                    <span key={t.id} data-word={t.name} style={Object.assign(chipStyle(K, true), {paddingRight: 6})}>
                        {t.name}
                        <button
                            type="button"
                            aria-label={`Remove “${t.name}”`}
                            onClick={() => onRemove(t.id)}
                            style={{border: 'none', background: 'transparent', color: K.onGold, width: 32, height: 32, borderRadius: 16, fontSize: 20, lineHeight: 1, cursor: 'pointer'}}
                        >
                            {'×'}
                        </button>
                    </span>
                ))}
            </div>
            {full ? null : (
                <form onSubmit={add} style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14}}>
                    <input
                        aria-label="Another word"
                        placeholder="Another word"
                        value={word}
                        maxLength={AI_LIMITS.nameMax}
                        onChange={e => {
                            setWord(e.target.value);
                            setError('');
                        }}
                        style={{
                            width: 200,
                            minHeight: 44,
                            boxSizing: 'border-box',
                            borderRadius: 12,
                            border: `2px solid ${K.border}`,
                            background: K.panel,
                            color: K.text,
                            padding: '0 14px',
                            fontFamily: 'inherit',
                            fontSize: 16
                        }}
                    />
                    <Button K={K} type="submit" disabled={!word.trim()}>Add</Button>
                </form>
            )}
            {error ? <div role="alert" style={{fontSize: 14, color: K.red, marginTop: 8}}>{error}</div> : null}
        </React.Fragment>
    );
};

const HOW = {
    colour: 'Strong colours work best, like a card, a cap or a toy. The biggest patch in the picture counts.',
    shape: 'Draw it with a thick pen on plain paper, or cut it out. Hold it so that the whole shape is in the picture.',
    objects: 'Hold it up so that the camera sees all of it.',
    text: 'Write or print the word in big, clear letters and hold it still.'
};

/** Step 2 for a look that needs no examples: which things should it look for? */
const KnownStep = ({look, things}) => {
    const {K, toggleAiKnown, addAiThing, removeAiThing} = useStudio();
    return (
        <div>
            <p style={ui(K).lead}>{HOW[look.id]}</p>
            {look.known ?
                <Chips look={look} things={things} onToggle={toggleAiKnown} /> :
                <Words things={things} onAdd={addAiThing} onRemove={removeAiThing} />}
        </div>
    );
};

export default KnownStep;
