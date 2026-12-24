import React, {useEffect, useRef} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';

import buttonStyle from './buttonStyle';

const Modal = ({title, onClose, children, width = 720}) => {
    const {K} = useStudio();
    const close = useRef(onClose);
    close.current = onClose;

    useEffect(() => {
        const onKey = event => {
            if (event.key === 'Escape') {
                close.current();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <div
            role="dialog"
            aria-modal="true"
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(20,12,46,0.6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 50,
                animation: 'tbFadeIn 0.18s ease',
                padding: 16
            }}
        >
            <div
                onClick={e => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: width,
                    maxHeight: '85vh',
                    overflow: 'auto',
                    background: K.panel,
                    color: K.text,
                    border: `2px solid ${K.ink}`,
                    borderRadius: 20,
                    boxShadow: '0 20px 50px rgba(20,12,46,0.45)',
                    padding: 22
                }}
            >
                <div style={{display: 'flex', alignItems: 'center', marginBottom: 14}}>
                    <h2 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 22, fontWeight: 700, color: K.text, flex: 1}}>{title}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        style={buttonStyle(K, 'quiet', false, true)}
                    >
                        Close
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
};

export default Modal;
