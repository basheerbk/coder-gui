import React from 'react';

import {moduleById} from '../../domain/modules';
import {moduleArtSrc} from '../build/ModuleArt.jsx';

import PartIcon from './PartIcon.jsx';

/** A part as it looks on the table, the same drawing as on the board; its icon when it has no module. */
const PartPicture = ({id, width = 58, height = 44, muted = false}) => {
    const src = moduleArtSrc(id);
    if (!src) {
        const mod = moduleById(id);
        return (
            <span style={{width, height, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <PartIcon id={id} color={mod ? mod.color : undefined} size={Math.min(width, height)} muted={muted} />
            </span>
        );
    }
    return (
        <img
            src={src}
            alt=""
            aria-hidden
            draggable={false}
            style={{
                display: 'block',
                flexShrink: 0,
                width,
                height,
                objectFit: 'contain',
                pointerEvents: 'none',
                filter: muted ? 'grayscale(1)' : 'none'
            }}
        />
    );
};

export default PartPicture;
