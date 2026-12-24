import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import buttonStyle from '../shared/buttonStyle';

/** What Studio built by the words of a wish. With an AI the chat says it instead (WishChat.jsx). */
const WishBar = () => {
    const {K, wish, view, closeWish} = useStudio();
    if (!wish || (view !== 'build' && view !== 'code')) {
        return null;
    }
    return (
        <div
            data-wish
            style={{flexShrink: 0, display: 'flex', alignItems: 'center', gap: 14, padding: '8px 18px', background: K.panel, borderBottom: `1.5px solid ${K.border}`, color: K.text, fontSize: 15, lineHeight: 1.4}}
        >
            <span role="status" style={{flex: 1, minWidth: 0}}>
                <b>{'Built from your wish:'}</b>
                {` ${wish.say}`}
                {wish.lines.map(text => <b key={text}>{` ${text}`}</b>)}
            </span>
            <button type="button" aria-label="Close this note" onClick={closeWish} style={Object.assign(buttonStyle(K, 'quiet', false, true), {minHeight: 38, padding: '0 11px'})}>
                {'×'}
            </button>
        </div>
    );
};

export default WishBar;
