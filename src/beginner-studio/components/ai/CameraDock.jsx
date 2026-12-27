import React from 'react';

import {useCamera} from '../../context/CameraContext.jsx';
import {useStudio} from '../../context/StudioContext.jsx';
import {lookOf} from '../../domain/ai/looks';
import {SEND} from '../../domain/friendlyUpload';
import {Button} from '../cloud/wizardUi.jsx';

import CameraPicture from './CameraPicture.jsx';

const SIDE = 128;
// A skeleton or a frame needs the whole picture.
const WIDE = 168;
/** Room under the program, so the last blocks can be scrolled out from behind the window. */
const DOCK_ROOM = 210;

/** A program that asks the camera needs it on: this little window shows what it sees and what it takes that for. */
const CameraDock = () => {
    const {K, ai} = useStudio();
    const {inProgram, status, progress, problem, stream, latest, answer, other, start, stop} = useCamera();
    if (!inProgram) {
        return null;
    }
    const look = lookOf(ai);
    const width = look.id === 'any' ? SIDE : WIDE;
    const thing = ai.things.find(t => t.id === answer);
    const nobody = answer === 'nothing' ? look.nothing : null;
    let body;
    if (status === 'on') {
        body = (
            <React.Fragment>
                <div style={{position: 'relative'}}>
                    <CameraPicture K={K} stream={stream} size={width} look={look.id} saw={latest} />
                    <button
                        type="button"
                        aria-label="Turn the camera off"
                        title="Turn the camera off"
                        onClick={stop}
                        style={{
                            position: 'absolute', top: 6, right: 6, width: 30, height: 30, borderRadius: 15, border: 'none',
                            background: K.panel, color: K.text, fontSize: 18, lineHeight: 1, cursor: 'pointer'
                        }}
                    >
                        {'×'}
                    </button>
                </div>
                <div role="status" style={{fontFamily: K.fontDisplay, fontSize: 16, fontWeight: 700, color: thing ? K.text : K.dim, textAlign: 'center', marginTop: 8}}>
                    {thing ? thing.name : (nobody || (look.taught && ai.samples.length ? 'Not sure' : look.place))}
                </div>
                {other ? (
                    <div role="alert" style={{fontSize: 14, color: K.text, marginTop: 6, lineHeight: 1.4}}>{`You changed what it learns. Click “${SEND}” again.`}</div>
                ) : null}
            </React.Fragment>
        );
    } else if (status === 'loading') {
        body = <div role="status" style={{fontSize: 14, fontWeight: 700, color: K.text}}>{progress ? `Camera: ${progress}%` : 'If Chrome asks, allow the camera.'}</div>;
    } else {
        body = (
            <React.Fragment>
                <div role={problem ? 'alert' : undefined} style={{fontSize: 14, color: K.text, marginBottom: 10, lineHeight: 1.4}}>
                    {problem || 'This program looks through your camera.'}
                </div>
                <Button K={K} onClick={start}>{problem ? 'Try again' : 'Turn it on'}</Button>
            </React.Fragment>
        );
    }
    return (
        <aside
            aria-label="Camera"
            style={{
                position: 'absolute',
                right: 16,
                bottom: 16,
                zIndex: 5,
                boxSizing: 'content-box',
                width,
                padding: 8,
                background: K.panel,
                border: `1.5px solid ${K.border}`,
                borderRadius: 20,
                boxShadow: K.shadow
            }}
        >
            {body}
        </aside>
    );
};

export {DOCK_ROOM};
export default CameraDock;
