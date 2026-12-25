import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {moduleById} from '../../domain/modules';
import buttonStyle from '../shared/buttonStyle';

/** While a part is picked: what to click next. It floats over the board, so the board stays where it is. */
const PickHint = () => {
    const {K, selectedModule, clearSelection} = useStudio();
    const picked = selectedModule ? moduleById(selectedModule) : null;
    if (!picked) {
        return null;
    }
    return (
        <div
            data-guide
            style={{
                position: 'absolute',
                zIndex: 5,
                top: 14,
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                maxWidth: 'calc(100% - 28px)',
                boxSizing: 'border-box',
                padding: '6px 6px 6px 16px',
                border: `1.5px solid ${K.border}`,
                borderRadius: 14,
                background: K.panel,
                boxShadow: K.shadow,
                color: K.text,
                fontSize: 15
            }}
        >
            <span role="status">
                <b>{'Click a glowing jack'}</b>
                {` to plug in the ${picked.name}.`}
            </span>
            <button type="button" onClick={clearSelection} style={buttonStyle(K, 'secondary', false, true)}>
                {'Cancel'}
            </button>
        </div>
    );
};

export default PickHint;
