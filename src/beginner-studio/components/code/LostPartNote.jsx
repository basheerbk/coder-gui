import React, {useCallback} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {hasLostPart} from '../../domain/guide';
import buttonStyle from '../shared/buttonStyle';

/** On the Code page, while a block belongs to a part that is no longer on the board. */
const LostPartNote = () => {
    const {K, view, program, connections, setView} = useStudio();
    const goBuild = useCallback(() => setView('build'), [setView]);
    if (view !== 'code' || !hasLostPart(program, connections)) {
        return null;
    }
    return (
        <div
            data-guide
            style={{
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '8px 18px',
                background: K.redSoft,
                borderBottom: `1.5px solid ${K.border}`,
                color: K.text,
                fontSize: 15,
                lineHeight: 1.4
            }}
        >
            <span role="status" style={{flex: 1, minWidth: 0}}>
                <b>{'A part is missing:'}</b>
                {' a block needs something that is not on the board. Add it in Build, or delete the block.'}
            </span>
            <button type="button" onClick={goBuild} style={buttonStyle(K, 'secondary', false, true)}>
                {'Go to Build'}
            </button>
        </div>
    );
};

export default LostPartNote;
