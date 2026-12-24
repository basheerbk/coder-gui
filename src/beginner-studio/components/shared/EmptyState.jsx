import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';

import buttonStyle from './buttonStyle';

const EmptyState = ({title, hint, actionLabel, onAction}) => {
    const {K} = useStudio();
    return (
        <div
            style={{
                padding: 28,
                textAlign: 'center',
                color: K.dim,
                animation: 'tbSlideIn 0.25s ease'
            }}
        >
            <div style={{fontFamily: K.fontDisplay, fontSize: 19, fontWeight: 700, color: K.text, marginBottom: 6}}>{title}</div>
            {hint ? <div style={{fontSize: 15, lineHeight: 1.5, marginBottom: 14}}>{hint}</div> : null}
            {actionLabel && onAction ? (
                <button
                    type="button"
                    onClick={onAction}
                    style={buttonStyle(K, 'primary')}
                >
                    {actionLabel}
                </button>
            ) : null}
        </div>
    );
};

export default EmptyState;
