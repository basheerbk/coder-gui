import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import buttonStyle from '../shared/buttonStyle';

const PanelToggles = () => {
    const {showCodePanel, setShowCodePanel, showSerial, setShowSerial, K} = useStudio();
    const chip = active => Object.assign(buttonStyle(K, 'quiet', false, true), active ? {borderColor: K.accent, color: K.accent, background: K.lilac} : null);
    return (
        <>
            <button
                type="button"
                aria-pressed={showCodePanel}
                onClick={() => setShowCodePanel(!showCodePanel)}
                style={chip(showCodePanel)}
            >
                {showCodePanel ? 'Hide code' : 'Show code'}
            </button>
            <button
                type="button"
                aria-pressed={showSerial}
                onClick={() => setShowSerial(!showSerial)}
                title="See what your board prints"
                style={chip(showSerial)}
            >
                Board messages
            </button>
        </>
    );
};

export default PanelToggles;
