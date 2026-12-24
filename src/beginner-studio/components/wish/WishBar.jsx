import React, {useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {MAX_WISH} from '../../domain/wish/ask';
import buttonStyle from '../shared/buttonStyle';

import useWish from './useWish';

const joined = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

const Bar = () => {
    const {K, wish, closeWish} = useStudio();
    const {ai, busy, no, ask, clear} = useWish(true);
    const [text, setText] = useState('');
    const submit = e => {
        e.preventDefault();
        ask(text).then(done => done && setText(''));
    };
    return (
        <div
            data-wish
            style={{flexShrink: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px', padding: '8px 18px', background: K.panel, borderBottom: `1.5px solid ${K.border}`, color: K.text, fontSize: 15, lineHeight: 1.4}}
        >
            <span role="status" style={{flex: '1 1 340px', minWidth: 0}}>
                {no ? <b>{no}</b> : (
                    <React.Fragment>
                        {wish.note ? `${wish.note} Studio built this by your words instead. ` : ''}
                        <b>{wish.by === 'ai' ? 'The AI built this:' : 'Built from your wish:'}</b>
                        {` ${wish.say || 'try it out.'}`}
                        {wish.missing.length ? <b>{` You also need: ${joined(wish.missing)}.`}</b> : null}
                        {wish.relay ? <b>{' Use the relay only for things with batteries, never for a wall socket.'}</b> : null}
                    </React.Fragment>
                )}
            </span>
            {ai ? (
                <form onSubmit={submit} style={{display: 'flex', gap: 8, flex: '1 1 300px', maxWidth: 460}}>
                    <input
                        aria-label="What should be different?"
                        value={text}
                        maxLength={MAX_WISH}
                        autoComplete="off"
                        placeholder="Change it: make it blink faster"
                        disabled={busy}
                        onChange={e => {
                            setText(e.target.value);
                            clear();
                        }}
                        style={{flex: 1, minWidth: 0, minHeight: 38, boxSizing: 'border-box', border: `2px solid ${K.border}`, borderRadius: 10, background: K.bg, color: K.text, fontFamily: 'inherit', fontSize: 15, padding: '0 12px'}}
                    />
                    <button type="submit" disabled={busy || !text.trim()} style={Object.assign(buttonStyle(K, 'secondary', busy || !text.trim(), true), {minHeight: 38})}>
                        {busy ? 'Thinking…' : 'Change it'}
                    </button>
                </form>
            ) : null}
            <button type="button" aria-label="Close this note" onClick={closeWish} style={Object.assign(buttonStyle(K, 'quiet', false, true), {minHeight: 38, padding: '0 11px'})}>
                {'×'}
            </button>
        </div>
    );
};

/** What was built from the wish, and the place to ask for a change, while building and coding. */
const WishBar = () => {
    const {wish, view} = useStudio();
    return wish && (view === 'build' || view === 'code') ? <Bar /> : null;
};

export default WishBar;
