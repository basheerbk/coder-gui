import React from 'react';

import buttonStyle from '../shared/buttonStyle';

/** Shared looks for the Cloud and Edge AI steps and Studio's dialogs. */
const ui = K => ({
    title: {fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700, color: K.text, margin: '0 0 4px'},
    lead: {fontSize: 15, color: K.sub, lineHeight: 1.5, margin: '0 0 12px'},
    label: {fontSize: 14, fontWeight: 700, color: K.sub, display: 'block', marginBottom: 4},
    input: {
        width: '100%',
        boxSizing: 'border-box',
        background: K.canvas,
        border: `1.5px solid ${K.border}`,
        borderRadius: 12,
        color: K.text,
        padding: '10px 12px',
        minHeight: 44,
        fontSize: 15,
        fontFamily: 'inherit'
    },
    small: {fontSize: 13, color: K.dim, lineHeight: 1.5},
    link: {
        background: 'none',
        border: 'none',
        padding: 0,
        color: K.accent,
        fontSize: 12,
        fontWeight: 600,
        cursor: 'pointer',
        textDecoration: 'underline'
    }
});

const Button = ({K, kind = 'secondary', disabled, onClick, children, autoFocus, type = 'button'}) => (
    <button
        type={type}
        disabled={disabled}
        onClick={onClick}
        autoFocus={autoFocus}
        style={buttonStyle(K, kind, disabled)}
    >
        {children}
    </button>
);

/** Coloured box for a problem or a tip, with an optional row of actions. */
const Note = ({K, tone = 'orange', title, children, actions}) => {
    const color = {red: K.red, orange: K.orange, green: K.green, blue: K.accent}[tone] || K.orange;
    const soft = {red: K.redSoft, orange: K.orangeSoft, green: K.greenSoft, blue: K.surface}[tone] || K.orangeSoft;
    return (
        <div
            role={tone === 'red' ? 'alert' : undefined}
            style={{
                fontSize: 13,
                color: K.text,
                background: soft,
                border: `1.5px solid ${color}`,
                borderRadius: 14,
                padding: '10px 12px',
                marginTop: 10,
                lineHeight: 1.5
            }}
        >
            {title ? <div style={{fontWeight: 700, marginBottom: children ? 2 : 0}}>{title}</div> : null}
            {children ? <div style={{color: K.sub}}>{children}</div> : null}
            {actions ? <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8}}>{actions}</div> : null}
        </div>
    );
};

/** Click-to-open extra help or settings, closed by default so the step stays short. */
const Disclosure = ({K, label, children}) => (
    <details style={{marginTop: 10}}>
        <summary style={{cursor: 'pointer', fontSize: 14, fontWeight: 700, color: K.accent, minHeight: 28}}>{label}</summary>
        <div style={{marginTop: 8}}>{children}</div>
    </details>
);

/** Board · WiFi · Upload · Live, with the current step highlighted. */
const Footer = ({children}) => (
    <div style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, flexWrap: 'wrap'}}>{children}</div>
);

const Spacer = () => <div style={{flex: 1}} />;

export {Button, Disclosure, Footer, Note, Spacer, ui};
