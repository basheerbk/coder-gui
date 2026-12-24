import React, {useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {confirmAdult} from '../../domain/wish/ask';
import buttonStyle from '../shared/buttonStyle';

/** Google lets only people of 18 and older use its AI: each account says so once. */
const AdultsOnly = ({centre}) => {
    const {K, setHelper} = useStudio();
    const [state, setState] = useState('');
    const confirm = async () => {
        setState('busy');
        const helper = await confirmAdult();
        if (helper) {
            setHelper(helper);
        } else {
            setState('failed');
        }
    };
    return (
        <div data-adults-only style={{textAlign: centre ? 'center' : 'left', fontSize: 15, lineHeight: 1.5}}>
            <p style={{margin: '0 0 10px'}}>
                {'With the AI helper you can ask for almost anything your parts can do. It is Google Gemini, and it is only for people of 18 and older.'}
            </p>
            <p style={{margin: '0 0 12px', fontSize: 14, color: K.sub}}>
                {'Google gets what you type and your project, and people at Google may read it. Leave out names and other private things.'}
            </p>
            <button type="button" disabled={state === 'busy'} onClick={confirm} style={buttonStyle(K, 'primary', state === 'busy', true)}>
                {'I am 18 or older, use the AI'}
            </button>
            {state === 'failed' ? <p role="alert" style={{margin: '10px 0 0'}}><b>{'That did not work. Refresh the page and try again.'}</b></p> : null}
        </div>
    );
};

export default AdultsOnly;
