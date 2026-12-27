import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {usesAi} from '../../domain/ai/aiPython';
import CameraDock, {DOCK_ROOM} from '../ai/CameraDock.jsx';
import EmptyState from '../shared/EmptyState.jsx';
import buttonStyle from '../shared/buttonStyle';
import ChatButton from '../wish/ChatButton.jsx';

import {useBlockDrag} from './BlockDrag.jsx';
import PanelToggles from './PanelToggles.jsx';
import {BlockList} from './ProgramBlock.jsx';

const LoopIcon = ({size = 14}) => (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
            d="M4 12a8 8 0 0113.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 01-13.7 5.6L4 15.3M4 20v-4.7h4.7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

const UpArrow = ({color}) => (
    <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden style={{display: 'block'}}>
        <path
            d="M1.5 6.5L6 2l4.5 4.5"
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

/** The board runs the program over and over; the line on the left goes back up to make that visible. */
const ForeverFrame = ({K, children}) => (
    <div style={{position: 'relative', maxWidth: 720, margin: '0 auto', padding: '0 14px 34px 34px'}}>
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                margin: '0 0 14px -34px',
                fontFamily: K.fontDisplay,
                fontSize: 17,
                fontWeight: 700,
                color: K.accent
            }}
        >
            <span style={{width: 24, display: 'flex', justifyContent: 'center'}}><LoopIcon size={18} /></span>
            {'Again and again'}
        </div>
        <div aria-hidden style={{position: 'absolute', left: 6, top: 28, pointerEvents: 'none'}}>
            <UpArrow color={K.accent} />
        </div>
        <div
            aria-hidden
            style={{
                position: 'absolute',
                left: 11,
                top: 31,
                bottom: 10,
                width: 18,
                borderLeft: `2px solid ${K.accent}`,
                borderBottom: `2px solid ${K.accent}`,
                borderBottomLeftRadius: 10,
                opacity: 0.55,
                pointerEvents: 'none'
            }}
        />
        {children}
        <div style={{position: 'absolute', bottom: 0, left: 36, fontSize: 14, fontWeight: 700, color: K.accent}}>
            {'then back to the top'}
        </div>
    </div>
);

const ProgramCanvas = () => {
    const {program, clearProgram, setView, connections, ai, K} = useStudio();
    const camera = Boolean(ai) && ai.kind === 'camera' && usesAi(program, ai);
    const {drag} = useBlockDrag();

    return (
        <div
            style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                backgroundColor: K.canvas,
                backgroundImage: `radial-gradient(circle, ${K.gridDot} 1px, transparent 1.4px)`,
                backgroundSize: '22px 22px',
                minHeight: 0,
                position: 'relative'
            }}
        >
            <div style={{display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, padding: '12px 18px 0'}}>
                <ChatButton />
                <PanelToggles />
                <button
                    type="button"
                    onClick={clearProgram}
                    disabled={!program.length}
                    title="Take all blocks out (Undo brings them back)"
                    style={buttonStyle(K, 'quiet', !program.length, true)}
                >
                    Clear
                </button>
            </div>
            <div
                data-program
                style={{
                    flex: 1,
                    overflowY: 'auto',
                    padding: `10px 18px ${camera ? DOCK_ROOM : 32}px`
                }}
            >
                {program.length === 0 ? (
                    <EmptyState
                        title={drag && drag.spot ? 'Drop it here' : 'Your program is empty'}
                        hint={connections.length ?
                            'Drag a block here from the left, or click it.' :
                            'Add parts in Build, then come back to add blocks.'}
                        actionLabel={connections.length ? null : 'Go to Build'}
                        onAction={connections.length ? null : () => setView('build')}
                    />
                ) : (
                    <ForeverFrame K={K}>
                        <BlockList blocks={program} tone={K.accent} />
                    </ForeverFrame>
                )}
            </div>
            {camera ? <CameraDock /> : null}
        </div>
    );
};

export default ProgramCanvas;
