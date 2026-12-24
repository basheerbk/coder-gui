import React, {useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {MAX_WISH} from '../../domain/wish/ask';
import buttonStyle from '../shared/buttonStyle';

import AdultsOnly from './AdultsOnly.jsx';
import {useWish} from './useWish';

const IDEAS = ['Turn on a light when it gets dark', 'Beep when something is close'];

/** "What do you want to make?" on the start page: type it, and Studio builds a project from it. */
const WishBox = () => {
    const {K, loadTemplate} = useStudio();
    const {ai, locked, busy, no, close, ask, clear} = useWish();
    const [text, setText] = useState('');
    const [about, setAbout] = useState(false);
    const linkStyle = {border: 'none', background: 'transparent', color: K.accent, fontFamily: 'inherit', fontSize: 15, fontWeight: 600, padding: '6px 2px', cursor: 'pointer'};
    const submit = e => {
        e.preventDefault();
        ask(text);
    };
    return (
        <section
            aria-label="Build from a wish"
            style={{textAlign: 'center', marginBottom: 'clamp(30px, 7vh, 64px)'}}
        >
            <form onSubmit={submit}>
                <h1 style={{margin: '0 0 18px', fontFamily: K.fontDisplay, fontSize: 36, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.01em'}}>
                    <label htmlFor="tb-wish">{'What do you want to make?'}</label>
                </h1>
                <div style={{display: 'flex', flexWrap: 'wrap', gap: 10}}>
                    <input
                        id="tb-wish"
                        value={text}
                        maxLength={MAX_WISH}
                        autoComplete="off"
                        placeholder="Type your idea"
                        disabled={busy}
                        onChange={e => {
                            setText(e.target.value);
                            clear();
                        }}
                        style={{flex: '1 1 320px', minWidth: 0, minHeight: 56, boxSizing: 'border-box', border: `2px solid ${K.ink}`, borderRadius: 14, background: K.panel, color: K.text, fontFamily: 'inherit', fontSize: 18, padding: '0 18px'}}
                    />
                    <button type="submit" disabled={busy || !text.trim()} style={Object.assign(buttonStyle(K, 'gold', busy || !text.trim()), {minHeight: 56, borderRadius: 14, padding: '0 24px', fontSize: 17})}>
                        {busy ? 'Thinking…' : 'Build it'}
                    </button>
                </div>
            </form>
            {no ? (
                <div role="alert" style={{marginTop: 12, fontSize: 15, lineHeight: 1.5}}>
                    <b>{no}</b>
                    {close.length ? (
                        <div style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '0 16px', marginTop: 4}}>
                            <span>{'These come close:'}</span>
                            {close.map(tpl => (
                                <button key={tpl.id} type="button" title={tpl.description} onClick={() => loadTemplate(tpl.id)} style={linkStyle}>
                                    {tpl.name}
                                </button>
                            ))}
                        </div>
                    ) : null}
                </div>
            ) : (
                <div style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '0 18px', marginTop: 10, fontSize: 15, color: K.sub}}>
                    <span>{'Try:'}</span>
                    {IDEAS.map(idea => (
                        <button key={idea} type="button" disabled={busy} onClick={() => setText(idea)} style={linkStyle}>{idea}</button>
                    ))}
                </div>
            )}
            {ai ? (
                <p data-wish-by style={{margin: '4px 0 0', fontSize: 14, color: K.sub}}>
                    {'An AI answers (Google Gemini). It can be wrong. Do not type names or other private things.'}
                </p>
            ) : null}
            {locked && !about ? (
                <button type="button" onClick={() => setAbout(true)} style={Object.assign({}, linkStyle, {fontSize: 14})}>{'Use the AI helper (18+)'}</button>
            ) : null}
            {locked && about ? <div style={{maxWidth: 560, margin: '12px auto 0'}}><AdultsOnly centre /></div> : null}
        </section>
    );
};

export default WishBox;
