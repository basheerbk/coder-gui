import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {LOOKS} from '../../domain/ai/looks';

const hand = 'M22 50V34l-6-7 4-4 6 6V10h6v16h2V7h6v19h2v-16h6v17h2V15h5v23c0 7-4 12-9 12z';

/** A small drawing of what each look finds. */
const LookPicture = ({K, id}) => {
    const line = {fill: 'none', stroke: K.ink, strokeWidth: 2.5, strokeLinejoin: 'round', strokeLinecap: 'round'};
    const dot = (x, y) => <circle key={`${x} ${y}`} cx={x} cy={y} r="3" fill={K.accent} />;
    const drawings = {
        hand: (
            <React.Fragment>
                <path d={hand} fill={K.gold} stroke={K.ink} strokeWidth="2" strokeLinejoin="round" />
                <path d="M34 46l-5-20v-10M34 46l3-22v-11M34 46l11-20v-10M34 46l18-14v-11" fill="none" stroke={K.accent} strokeWidth="2" />
                {[[34, 46], [29, 26], [29, 16], [37, 24], [37, 13], [45, 26], [45, 16], [52, 32], [52, 21]].map(p => dot(...p))}
            </React.Fragment>
        ),
        body: (
            <React.Fragment>
                <circle cx="36" cy="13" r="7" fill={K.gold} stroke={K.ink} strokeWidth="2" />
                <path d="M36 21v18M36 26L20 14M36 26l16-12M36 39l-9 15M36 39l9 15" {...line} stroke={K.accent} />
                {[[20, 14], [52, 14], [36, 26], [36, 39], [27, 54], [45, 54]].map(p => dot(...p))}
            </React.Fragment>
        ),
        colour: (
            <React.Fragment>
                <circle cx="24" cy="24" r="13" fill="#D3213B" stroke={K.ink} strokeWidth="2" />
                <circle cx="48" cy="24" r="13" fill="#2563D9" stroke={K.ink} strokeWidth="2" />
                <circle cx="36" cy="43" r="13" fill="#2E9E54" stroke={K.ink} strokeWidth="2" />
            </React.Fragment>
        ),
        shape: (
            <React.Fragment>
                <circle cx="20" cy="20" r="11" {...line} />
                <path d="M41 9h22v22H41z" {...line} />
                <path d="M36 36l13 19H23z" {...line} stroke={K.accent} />
            </React.Fragment>
        ),
        objects: (
            <React.Fragment>
                <path d="M20 22h26v20c0 6-4 10-10 10h-6c-6 0-10-4-10-10zM46 27h5c4 0 6 3 6 6s-2 7-6 7h-5" fill={K.gold} stroke={K.ink} strokeWidth="2.5" strokeLinejoin="round" />
                <path d="M12 20v-9h9M60 11h-9M12 46v9h9M60 55h-9M60 11v9M60 55v-9" {...line} stroke={K.accent} />
            </React.Fragment>
        ),
        text: (
            <React.Fragment>
                <rect x="9" y="16" width="54" height="32" rx="5" fill={K.panel} stroke={K.ink} strokeWidth="2.5" />
                <text x="36" y="38" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="17" fontWeight="700" fill={K.accent}>GO</text>
            </React.Fragment>
        ),
        any: (
            <React.Fragment>
                <rect x="10" y="12" width="52" height="38" rx="5" fill={K.panel} stroke={K.ink} strokeWidth="2.5" />
                <path d="M36 20l3.4 7 7.6 1-5.5 5.3 1.3 7.7-6.8-3.7-6.8 3.7 1.3-7.7L25 28l7.6-1z" fill={K.gold} stroke={K.ink} strokeWidth="2" strokeLinejoin="round" />
            </React.Fragment>
        )
    };
    return <svg width="84" height="70" viewBox="0 0 72 60" aria-hidden="true">{drawings[id]}</svg>;
};

/** The camera's one question: what to look for. */
const LookPicker = ({look, onPick}) => {
    const {K} = useStudio();
    return (
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(204px, 1fr))', gap: 14}}>
            {LOOKS.map(l => (
                <button
                    key={l.id}
                    type="button"
                    className="tb-lift tb-paper"
                    aria-pressed={look === l.id}
                    onClick={() => onPick(l.id)}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        textAlign: 'left',
                        background: K.panel,
                        border: `2px solid ${look === l.id ? K.accent : K.ink}`,
                        borderRadius: 18,
                        padding: 14,
                        boxShadow: K.shadow,
                        color: K.text,
                        cursor: 'pointer',
                        fontFamily: 'inherit'
                    }}
                >
                    <span
                        style={{
                            alignSelf: 'stretch',
                            height: 86,
                            borderRadius: 12,
                            background: K.lilac,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: 12
                        }}
                    >
                        <LookPicture K={K} id={l.id} />
                    </span>
                    <span style={{fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700}}>{l.label}</span>
                    <span style={{fontSize: 15, color: K.sub, lineHeight: 1.4, marginTop: 3}}>{l.blurb}</span>
                </button>
            ))}
        </div>
    );
};

export default LookPicker;
