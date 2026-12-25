import React, {useCallback} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {cables, onBoard, programSentence} from '../../domain/guide';

const first = text => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Under the Upload button, once for each way of plugging in: what the board does now, and what to check if not. */
const DoneNote = ({onClose}) => {
    const {K, connections, program, ai, setView, setShowSerial} = useStudio();
    const sentence = programSentence(program, connections, ai);
    const showMessages = useCallback(() => {
        setView('code');
        setShowSerial(true);
        onClose();
    }, [setView, setShowSerial, onClose]);
    return (
        <div data-done>
            <b>{'It’s on your board!'}</b>
            {sentence ? <div style={{marginTop: 4}}>{first(sentence)}</div> : null}
            <details style={{marginTop: 8, color: K.sub}}>
                <summary style={{cursor: 'pointer', fontWeight: 700, color: K.accent}}>{'Nothing happens?'}</summary>
                <ul style={{margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.55}}>
                    {cables(connections).map(w => <li key={w.id}>{`Is the ${w.name} plugged into ${w.jack}, until it clicks?`}</li>)}
                    {onBoard(connections).map(o => <li key={o.name}>{`The ${o.name} is ${o.spot} on the board itself.`}</li>)}
                    <li>{'Press RESET on the board once. The program starts again.'}</li>
                    <li>
                        {'See what your board says: '}
                        <button
                            type="button"
                            onClick={showMessages}
                            style={{border: 'none', background: 'transparent', padding: 0, color: K.accent, font: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer'}}
                        >
                            {'Board messages'}
                        </button>
                    </li>
                </ul>
            </details>
        </div>
    );
};

export default DoneNote;
