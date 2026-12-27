import React, {useState} from 'react';

import {ideaLink, openedIdea} from '../../../lib/home-idea';
import SendLink from '../../../lib/SendLink.jsx';
import {useStudio} from '../../context/StudioContext.jsx';
import buttonStyle from '../shared/buttonStyle';

/** Studio needs a computer: the board plugs in there. On a phone (CSS shows this only there) it says so. */
const SmallScreenNote = () => {
    const {K} = useStudio();
    const [closed, setClosed] = useState(false);
    if (closed) {
        return null;
    }
    return (
        <div className="tb-phone" role="dialog" aria-label="Studio needs a computer" style={{background: K.bg, color: K.text}}>
            <div style={{maxWidth: 420, margin: '0 auto', padding: '48px 24px'}}>
                <h1 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 28, lineHeight: 1.2}}>{'Open Studio on a computer'}</h1>
                <p style={{fontSize: 17, lineHeight: 1.5, color: K.sub}}>
                    {'Your board plugs into a computer with a USB cable, and Studio needs a bigger screen. Use Chrome or Edge there.'}
                </p>
                <SendLink
                    style={Object.assign(buttonStyle(K, 'gold'), {width: '100%'})}
                    title="TinkerBit"
                    url={ideaLink(openedIdea())}
                />
                <p style={{fontSize: 17, lineHeight: 1.5, color: K.sub, marginTop: 28}}>
                    {'On your phone you can control a board that is already online.'}
                </p>
                <a href="/iot" style={Object.assign(buttonStyle(K, 'secondary'), {width: '100%', textDecoration: 'none', marginBottom: 14})}>
                    {'Open TinkerBit Cloud'}
                </a>
                <button type="button" onClick={() => setClosed(true)} style={Object.assign(buttonStyle(K, 'quiet'), {width: '100%'})}>
                    {'Look at Studio anyway'}
                </button>
            </div>
        </div>
    );
};

export default SmallScreenNote;
