import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {moduleById} from '../../domain/modules';

import {Button, Footer, Note, Spacer, ui} from './wizardUi.jsx';

/**
 * First stop when the project has no Cloud part yet. Bluetooth, which stops Cloud from going in, is
 * shown with a Remove button instead of a hint that disappears.
 */
const PartStep = ({onClose}) => {
    const {K, connections, selectModule, disconnect} = useStudio();
    const s = ui(K);
    const ble = connections.find(c => {
        const mod = moduleById(c.moduleId);
        return mod && mod.id === 'ble';
    });

    return (
        <div>
            <h3 style={s.title}>Use this project with your phone</h3>
            <p style={s.lead}>
                With IoT, your board sends its readings to your phone and takes orders from it, over WiFi.
            </p>
            {ble ? (
                <Note
                    K={K}
                    title="One part is in the way"
                >
                    Cloud and Bluetooth cannot run together.
                    Removing a part also removes its blocks (Undo brings them back).
                    <div style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 8}}>
                        <b style={{flex: 1, color: K.text}}>{'Bluetooth'}</b>
                        <Button K={K} onClick={() => disconnect(ble.id)}>Remove</Button>
                    </div>
                </Note>
            ) : null}
            <Footer>
                <Button K={K} onClick={onClose}>Not now</Button>
                <Spacer />
                <Button K={K} kind="primary" disabled={Boolean(ble)} onClick={() => selectModule('cloud')}>
                    Add IoT
                </Button>
            </Footer>
        </div>
    );
};

export default PartStep;
