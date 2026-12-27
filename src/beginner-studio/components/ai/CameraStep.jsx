import React from 'react';

import {useCamera} from '../../context/CameraContext.jsx';
import {useStudio} from '../../context/StudioContext.jsx';
import {Button, ui} from '../cloud/wizardUi.jsx';

import CameraPicture from './CameraPicture.jsx';
import Working from './Working.jsx';

/** Edge AI with the camera, step 1: turn it on, then see what it sees. */
const CameraStep = () => {
    const {K} = useStudio();
    const {status, progress, problem, stream, start, stop} = useCamera();
    const s = ui(K);
    if (status === 'on') {
        return (
            <div style={{display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap'}}>
                <CameraPicture K={K} stream={stream} size={168} />
                <div style={{flex: '1 1 240px'}}>
                    <p style={Object.assign({}, s.lead, {margin: '0 0 8px'})}>
                        This is what the AI sees. The pictures stay on this computer and are not saved.
                    </p>
                    <button type="button" onClick={stop} style={Object.assign({}, s.link, {fontSize: 15, textDecoration: 'none'})}>Turn it off</button>
                </div>
            </div>
        );
    }
    if (status === 'loading') {
        return progress ?
            <Working K={K} text={progress < 100 ? `Getting the camera AI ready: ${progress}%` : 'Almost there…'} percent={progress} /> :
            <Working K={K} text="If Chrome asks, allow the camera." percent={0} />;
    }
    return (
        <div>
            {problem ? <div role="alert" style={{fontSize: 15, fontWeight: 700, color: K.text, lineHeight: 1.5, marginBottom: 14}}>{problem}</div> : (
                <p style={s.lead}>The pictures stay on this computer and are not saved. The first time, about 7 MB is loaded.</p>
            )}
            <Button K={K} kind="primary" onClick={start}>{problem ? 'Try again' : 'Turn on my camera'}</Button>
        </div>
    );
};

export default CameraStep;
