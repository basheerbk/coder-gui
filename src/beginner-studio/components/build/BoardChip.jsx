import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {activeBoard} from '../../domain/boards';

const ICON = {
    'width': 14,
    'height': 14,
    'viewBox': '0 0 16 16',
    'fill': 'none',
    'stroke': 'currentColor',
    'strokeWidth': 1.6,
    'strokeLinecap': 'round',
    'strokeLinejoin': 'round',
    'aria-hidden': true
};

// A click here must not pan the board or clear the selection.
const stopEvent = event => event.stopPropagation();

/**
 * Names the project's board in the corner of the build view; opens the list to choose another one.
 * @returns {React.ReactElement} the button
 */
const BoardChip = () => {
    const {K, setBoardPicker} = useStudio();
    const {name} = activeBoard();
    return (
        <button
            type="button"
            aria-label={`Board: ${name}. Change board`}
            title="The board this project is for"
            aria-haspopup="dialog"
            onPointerDown={stopEvent}
            onClick={event => {
                stopEvent(event);
                setBoardPicker({to: null});
            }}
            style={{
                position: 'absolute',
                left: 12,
                top: 12,
                zIndex: 1,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                height: 32,
                padding: '0 10px',
                background: K.panel,
                color: K.text,
                border: `1px solid ${K.border}`,
                borderRadius: 10,
                boxShadow: '0 4px 14px rgba(0,0,0,0.15)',
                font: 'inherit',
                fontSize: 12,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer'
            }}
        >
            <svg {...ICON}>
                <path d="M4.5 4.5h7v7h-7zM6.5 2v2.5M9.5 2v2.5M6.5 11.5V14M9.5 11.5V14" />
                <path d="M2 6.5h2.5M2 9.5h2.5M11.5 6.5H14M11.5 9.5H14" />
            </svg>
            {name}
            <svg
                {...ICON}
                width={12}
                height={12}
            >
                <path d="M4 6l4 4 4-4" />
            </svg>
        </button>
    );
};

export default BoardChip;
