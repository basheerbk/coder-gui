import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import buttonStyle from '../shared/buttonStyle';

/** The browser has no room or does not allow saving: the student hears it before the work is gone. */
const NotSavedNote = () => {
    const {K, notSaved, setShowMyProjects} = useStudio();
    if (!notSaved) {
        return null;
    }
    return (
        <div
            role="alert"
            style={{
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '8px 18px',
                background: K.redSoft,
                borderBottom: `2px solid ${K.red}`,
                color: K.text,
                fontSize: 15,
                lineHeight: 1.4
            }}
        >
            <span style={{flex: 1, minWidth: 0}}>
                <b>{'Your work is not being saved.'}</b>
                {' This browser has no room for it. Save it to a file, or delete a project you do not need.'}
            </span>
            <button type="button" onClick={() => setShowMyProjects(true)} style={buttonStyle(K, 'secondary', false, true)}>
                {'Open My projects'}
            </button>
        </div>
    );
};

export default NotSavedNote;
