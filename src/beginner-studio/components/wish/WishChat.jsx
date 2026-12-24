import React, {useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {MAX_WISH} from '../../domain/wish/ask';
import buttonStyle from '../shared/buttonStyle';

import AdultsOnly from './AdultsOnly.jsx';
import {useWishChat} from './useWish';

const IDEAS = ['How does it work?', 'What can I try next?'];

const Bubble = ({mine, K, children}) => (
    <div
        data-said={mine ? 'me' : 'ai'}
        style={{
            alignSelf: mine ? 'flex-end' : 'flex-start',
            maxWidth: '90%',
            flexShrink: 0,
            padding: '9px 13px',
            borderRadius: mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
            background: mine ? K.accent : K.lilac,
            color: mine ? K.onAccent : K.text,
            fontSize: 15,
            lineHeight: 1.45,
            overflowWrap: 'anywhere'
        }}
    >
        {children}
    </div>
);

const Panel = ({locked, busy, ask}) => {
    const {K, chat, program, canUndo, undo, setChatOpen} = useStudio();
    const [text, setText] = useState('');
    const end = useRef(null);
    useEffect(() => {
        if (end.current) {
            end.current.scrollTop = end.current.scrollHeight;
        }
        // canUndo: "Undo this change" comes a moment after the answer.
    }, [chat, busy, canUndo]);

    const send = () => {
        if (!busy && text.trim()) {
            ask(text);
            setText('');
        }
    };
    const last = chat[chat.length - 1];
    const asked = chat.filter(m => m.from === 'me').length;
    const linkStyle = {border: 'none', background: 'transparent', color: K.accent, fontFamily: 'inherit', fontSize: 14, fontWeight: 700, padding: '6px 2px', cursor: 'pointer', textAlign: 'left'};

    return (
        <aside
            className="tb-chat"
            aria-label="Helper"
            style={{flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0, background: K.panel, borderLeft: `1.5px solid ${K.border}`, color: K.text}}
        >
            <div style={{display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 12px 10px 16px', borderBottom: `1.5px solid ${K.border}`}}>
                <div style={{flex: 1, minWidth: 0}}>
                    <h2 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700}}>{'Helper'}</h2>
                    <span style={{fontSize: 13, color: K.sub}}>{'An AI (Google Gemini). It can be wrong.'}</span>
                </div>
                <button type="button" aria-label="Close the helper" onClick={() => setChatOpen(false)} style={Object.assign(buttonStyle(K, 'quiet', false, true), {padding: '0 11px'})}>
                    {'×'}
                </button>
            </div>
            {locked ? <div style={{padding: 16, overflowY: 'auto'}}><AdultsOnly /></div> : null}
            {locked ? null : <div
                ref={end}
                role="log"
                aria-live="polite"
                style={{flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, padding: 16}}
            >
                {chat.length ? null : <Bubble K={K}>{'Tell me what to change in this project, or ask me about it.'}</Bubble>}
                {chat.map(m => (
                    <Bubble key={m.id} mine={m.from === 'me'} K={K}>
                        {m.text}
                        {m.lines.map(more => <b key={more} style={{display: 'block', marginTop: 6}}>{more}</b>)}
                    </Bubble>
                ))}
                {busy ? <Bubble K={K}>{'Thinking…'}</Bubble> : null}
                {!busy && last && last.program && last.program === program && canUndo ? (
                    <button type="button" onClick={undo} style={Object.assign({}, linkStyle, {alignSelf: 'flex-start', flexShrink: 0, marginTop: -6})}>{'Undo this change'}</button>
                ) : null}
                {!busy && asked < 2 ? (
                    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', marginTop: 4}}>
                        {IDEAS.map(idea => <button key={idea} type="button" onClick={() => ask(idea)} style={linkStyle}>{idea}</button>)}
                    </div>
                ) : null}
            </div>}
            {locked ? null : <form
                onSubmit={e => {
                    e.preventDefault();
                    send();
                }}
                style={{display: 'flex', alignItems: 'flex-end', gap: 8, padding: 12, borderTop: `1.5px solid ${K.border}`}}
            >
                <textarea
                    aria-label="Message to the helper"
                    rows={2}
                    value={text}
                    maxLength={MAX_WISH}
                    placeholder="Make it blink faster"
                    onChange={e => setText(e.target.value)}
                    onKeyDown={e => {
                        // Enter while a keyboard for Malayalam or Hindi is still composing only ends the word.
                        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault();
                            send();
                        }
                    }}
                    style={{flex: 1, minWidth: 0, resize: 'none', border: `2px solid ${K.border}`, borderRadius: 12, background: K.bg, color: K.text, fontFamily: 'inherit', fontSize: 15, lineHeight: 1.4, padding: '8px 11px'}}
                />
                <button type="submit" disabled={busy || !text.trim()} style={buttonStyle(K, 'primary', busy || !text.trim(), true)}>{'Send'}</button>
            </form>}
        </aside>
    );
};

/**
 * A chat beside the board and the program, when there is an AI to talk to. It stays mounted, so an answer that
 * is on its way is not lost when the student looks at another step.
 */
const WishChat = () => {
    const {K, view, chatOpen, setChatOpen, showCodePanel, showSerial} = useStudio();
    const {helper, busy, ask} = useWishChat();
    if (!helper || (view !== 'build' && view !== 'code')) {
        return null;
    }
    // The code and the messages need the same place.
    if (chatOpen && !(view === 'code' && (showCodePanel || showSerial))) {
        return <Panel locked={!helper.adult} busy={busy} ask={ask} />;
    }
    return (
        <div style={{flexShrink: 0, padding: '14px 8px', background: K.panel, borderLeft: `1.5px solid ${K.border}`}}>
            <button
                type="button"
                onClick={() => setChatOpen(true)}
                title="Change this project by asking"
                style={Object.assign(buttonStyle(K, 'quiet', false, true), {flexDirection: 'column', gap: 4, padding: '9px 7px', fontSize: 13})}
            >
                <svg width="22" height="20" viewBox="0 0 22 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 2h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 14h-8l-5 4v-4H3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 3 2z" />
                </svg>
                {'Helper'}
            </button>
        </div>
    );
};

export default WishChat;
