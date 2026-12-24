import React, {useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {MAX_WISH} from '../../domain/wish/ask';
import buttonStyle from '../shared/buttonStyle';

import useWish from './useWish';

const IDEAS = ['Turn on a light when it gets dark', 'Beep when something is close', 'Open the door when I press the button'];

/** "What do you want to make?" on the start page: type it, and Studio builds a project from it. */
const WishBox = () => {
    const {K, loadTemplate} = useStudio();
    const {ai, busy, no, close, ask, clear} = useWish(false);
    const [text, setText] = useState('');
    const linkStyle = {border: `1.5px solid ${K.border}`, background: K.panel, color: K.text, borderRadius: 999, fontFamily: 'inherit', fontSize: 14, fontWeight: 600, padding: '7px 14px', cursor: 'pointer'};
    const submit = e => {
        e.preventDefault();
        ask(text);
    };
    return (
        <section
            aria-label="Build from a wish"
            style={{border: `2px solid ${K.ink}`, borderRadius: 18, background: K.lilac, boxShadow: K.shadowSmall, padding: '16px 18px', marginBottom: 26}}
        >
            <form onSubmit={submit}>
                <label htmlFor="tb-wish" style={{display: 'block', fontFamily: K.fontDisplay, fontSize: 24, fontWeight: 700, lineHeight: 1.2, marginBottom: 10}}>
                    {'What do you want to make?'}
                </label>
                <div style={{display: 'flex', flexWrap: 'wrap', gap: 10}}>
                    <input
                        id="tb-wish"
                        value={text}
                        maxLength={MAX_WISH}
                        autoComplete="off"
                        placeholder="For example: turn on a light when it gets dark"
                        disabled={busy}
                        onChange={e => {
                            setText(e.target.value);
                            clear();
                        }}
                        style={{flex: '1 1 320px', minWidth: 0, minHeight: 48, boxSizing: 'border-box', border: `2px solid ${K.ink}`, borderRadius: 12, background: K.panel, color: K.text, fontFamily: 'inherit', fontSize: 17, padding: '0 14px'}}
                    />
                    <button type="submit" disabled={busy || !text.trim()} style={Object.assign(buttonStyle(K, 'gold', busy || !text.trim()), {minHeight: 48})}>
                        {busy ? 'Thinking…' : 'Build it'}
                    </button>
                </div>
            </form>
            {no ? (
                <div role="alert" style={{marginTop: 12, fontSize: 15, lineHeight: 1.5}}>
                    <b>{no}</b>
                    {close.length ? (
                        <div style={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8}}>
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
                <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12}}>
                    {IDEAS.map(idea => (
                        <button key={idea} type="button" disabled={busy} onClick={() => setText(idea)} style={linkStyle}>{idea}</button>
                    ))}
                </div>
            )}
            {ai === null ? null : (
                <p data-wish-by style={{margin: '10px 0 0', fontSize: 14, color: K.sub}}>
                    {ai ?
                        'An AI answers (Gemini, only for tests on this computer). It can be wrong. Do not type names or other private things.' :
                        'Studio goes by your words, without an AI. Nothing you type leaves this computer.'}
                </p>
            )}
        </section>
    );
};

export default WishBox;
