import React, {useEffect} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import board from '../../domain/board';
import {Button} from '../cloud/wizardUi.jsx';
import Modal from '../shared/Modal.jsx';

const Note = ({removed}) => {
    const {K, connections, closeMovedNote} = useStudio();
    const text = {margin: '0 0 10px', fontSize: 14, lineHeight: 1.5, color: K.text};

    useEffect(() => {
        const onKey = event => {
            if (event.key === 'Escape') {
                closeMovedNote();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [closeMovedNote]);

    return (
        <Modal
            title="Your project was changed for the new board"
            onClose={closeMovedNote}
            width={460}
        >
            <p style={text}>
                {`You made this project for an older board. Studio now works only with the ${board.name}.`}
            </p>
            {removed.length ? (
                <React.Fragment>
                    <p style={text}>
                        {'These parts have no place on it, so they were taken out with their blocks:'}
                    </p>
                    <ul style={Object.assign({}, text, {paddingLeft: 20})}>
                        {removed.map(name => <li key={name}><b>{name}</b></li>)}
                    </ul>
                    <p style={text}>
                        {'If a block asks for a sensor now, pick another one in it or delete the block.'}
                    </p>
                </React.Fragment>
            ) : null}
            {connections.length ? (
                <p style={text}>
                    {'Some parts are in other jacks now. Plug yours in where the picture shows them.'}
                </p>
            ) : null}
            <div style={{display: 'flex', justifyContent: 'flex-end', marginTop: 16}}>
                <Button
                    K={K}
                    kind="primary"
                    autoFocus
                    onClick={closeMovedNote}
                >
                    {'OK'}
                </Button>
            </div>
        </Modal>
    );
};

/**
 * Says what changed when a project of the older board (Maker ESP32) is opened: domain/olderBoard.js.
 * @returns {React.ReactElement|null} the dialog, until the student closes it
 */
const MovedProjectDialog = () => {
    const {moved} = useStudio();
    return moved ? <Note removed={moved.removed} /> : null;
};

export default MovedProjectDialog;
