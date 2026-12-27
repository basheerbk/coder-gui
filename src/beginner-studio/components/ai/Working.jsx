import React from 'react';

/** What is going on, with a bar that fills up. */
const Working = ({K, text, percent}) => (
    <div role="status">
        <div style={{fontSize: 15, fontWeight: 600, color: K.text, marginBottom: 8}}>{text}</div>
        <div style={{height: 10, borderRadius: 5, background: K.offSoft, overflow: 'hidden', maxWidth: 420}}>
            <div style={{height: '100%', width: `${Math.max(4, Math.min(100, percent || 0))}%`, background: K.accent, transition: 'width .2s'}} />
        </div>
    </div>
);

export default Working;
