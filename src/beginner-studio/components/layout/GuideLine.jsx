import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {useUpload} from '../../context/UploadContext.jsx';
import {friendlyUpload} from '../../domain/friendlyUpload';
import {hasLostPart, plugSentence, programSentence} from '../../domain/guide';
import {moduleById} from '../../domain/modules';
import buttonStyle from '../shared/buttonStyle';

const buildGuide = ({connections, selectedModule, clearSelection, setView, setShowProjectLibrary}) => {
    const picked = selectedModule ? moduleById(selectedModule) : null;
    if (picked) {
        return {lead: 'Click a glowing jack', text: `to plug in the ${picked.name}.`, action: 'Cancel', onAction: clearSelection};
    }
    if (!connections.length) {
        return {
            lead: 'Start here:',
            text: 'pick a part from the list on the left.',
            action: 'See ready-made projects',
            onAction: () => setShowProjectLibrary(true)
        };
    }
    return {
        lead: 'Do this on your real board:',
        text: plugSentence(connections),
        action: 'Done, show the code',
        onAction: () => setView('code')
    };
};

const codeGuide = ({connections, program, ai, setView}) => {
    if (!connections.length && !program.length) {
        return {lead: 'Your program needs a part first.', text: '', action: 'Go to Build', onAction: () => setView('build')};
    }
    if (!program.length) {
        return {lead: 'Drag a block', text: 'from the left into the middle, or click it.'};
    }
    if (hasLostPart(program, connections)) {
        return {lead: 'A part is missing:', text: 'a block needs something that is not on the board. Add it in Build, or delete the block.', action: 'Go to Build', onAction: () => setView('build')};
    }
    const sentence = programSentence(program, connections, ai);
    const next = {action: 'Next: run it', onAction: () => setView('run')};
    return Object.assign(next, sentence ?
        {lead: 'Read it like a sentence:', text: sentence} :
        {lead: 'Almost there:', text: 'put a block inside, so something happens.'});
};

const runGuide = ({program, setView}, upload) => {
    if (upload.busy) {
        return {lead: 'One moment:', text: friendlyUpload(upload).text};
    }
    if (upload.supported === false) {
        return {lead: 'Open Studio in Chrome or Edge.', text: 'This browser cannot talk to your board.'};
    }
    if (upload.onBoard) {
        return {lead: 'It is on your board!', text: 'Now try it out.', action: 'Change the program', onAction: () => setView('code')};
    }
    if (!program.length) {
        return {lead: 'There is nothing to send yet.', text: '', action: 'Go to Code', onAction: () => setView('code')};
    }
    return upload.connected ?
        {lead: 'Your board is ready.', text: 'Click Upload to send your program to it.'} :
        {lead: 'Connect your board', text: 'with the USB cable, then click Connect board.'};
};

/** One line that always says what to do now, on each of the three steps. */
const GuideLine = () => {
    const studio = useStudio();
    const upload = useUpload();
    const {view, K} = studio;
    const guide = {build: buildGuide, code: codeGuide, run: runGuide}[view];
    if (!guide) {
        return null;
    }
    const {lead, text, action, onAction} = guide(studio, upload);
    return (
        <div
            data-guide
            style={{
                flexShrink: 0,
                minHeight: 58,
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: '8px 18px',
                background: K.lilac,
                borderBottom: `1.5px solid ${K.border}`,
                color: K.text,
                fontSize: 16,
                lineHeight: 1.4
            }}
        >
            <span role="status" style={{flex: 1, minWidth: 0}}>
                <b>{lead}</b>
                {text ? ` ${text}` : ''}
            </span>
            {action ? (
                <button type="button" onClick={onAction} style={Object.assign(buttonStyle(K, 'secondary', false, true), {minHeight: 40, fontSize: 15})}>
                    {action}
                </button>
            ) : null}
        </div>
    );
};

export default GuideLine;
