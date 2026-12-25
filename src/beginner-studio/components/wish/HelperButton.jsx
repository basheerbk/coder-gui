import PropTypes from 'prop-types';
import React, {useCallback} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import buttonStyle from '../shared/buttonStyle';

/** Opens the chat (WishChat.jsx). It is there only while the chat is closed, and only when there is an AI. */
const HelperButton = ({floating}) => {
    const {K, view, helper, chatOpen, setChatOpen, showCodePanel, showSerial} = useStudio();
    const open = useCallback(() => setChatOpen(true), [setChatOpen]);
    // On the Code page the code and the messages take the chat's place.
    const hidden = view === 'code' && (showCodePanel || showSerial);
    if (!helper || (view !== 'build' && view !== 'code') || (chatOpen && !hidden)) {
        return null;
    }
    return (
        <button
            type="button"
            onClick={open}
            title="Change this project by asking"
            style={Object.assign(
                buttonStyle(K, 'quiet', false, true),
                {display: 'inline-flex', alignItems: 'center', gap: 7},
                floating ? {position: 'absolute', zIndex: 4, top: 14, right: 14, background: K.panel, boxShadow: K.shadow} : null
            )}
        >
            <svg width="17" height="16" viewBox="0 0 22 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 2h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 14h-8l-5 4v-4H3a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 3 2z" />
            </svg>
            {'Helper'}
        </button>
    );
};

HelperButton.propTypes = {
    floating: PropTypes.bool
};

export default HelperButton;
