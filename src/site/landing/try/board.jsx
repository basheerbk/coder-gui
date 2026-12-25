import PropTypes from 'prop-types';
import React from 'react';

import BoardArt from '../../../beginner-studio/components/build/BoardArt.jsx';
import {SceneDefs} from '../../../beginner-studio/components/build/ConnectionsLayer.jsx';
import {
    artPlacement, connectionBox, hasModuleArt, moduleArtSrc, spreadConnections
} from '../../../beginner-studio/components/build/ModuleArt.jsx';
import Rj11Cable from '../../../beginner-studio/components/build/Rj11Cable.jsx';
import {MODULE_ART} from '../../../beginner-studio/assets/hub';
import {cables} from '../../../beginner-studio/domain/guide';
import {moduleById} from '../../../beginner-studio/domain/modules';
import {BOARD, portById, portLinks, portPosition} from '../../../beginner-studio/domain/ports';
import {templateById} from '../../../beginner-studio/domain/templates';
import {light as K} from '../../../beginner-studio/domain/tokens';
import buildFromWords from '../../../beginner-studio/domain/wish/byWords';
import {closeTo} from '../../../beginner-studio/domain/wish/words';

// The home page loads this file after the page itself: Studio's own board, parts and word matcher.
const MARGIN = 26;
const noop = () => {};

const shown = (idea, name, says, connections) => ({
    idea,
    name,
    says,
    connections: spreadConnections(connections),
    plugs: cables(connections).map(plug => Object.assign({picture: moduleArtSrc(plug.moduleId)}, plug))
});

/**
 * What the board looks like for an idea. Nothing leaves the browser: this knows words, there is no AI.
 * @param {string} text what the visitor typed
 * @returns {{made: object}|{close: Array}} the project, or ready-made ones that come near
 */
const fromWish = text => {
    const project = buildFromWords(text);
    return project ?
        {made: shown({wish: text}, project.name, project.say, project.connections)} :
        {close: closeTo(text).map(({id, name}) => ({id, name}))};
};

const fromTemplate = id => {
    const template = templateById(id);
    return {made: shown({template: id}, template.name, `${template.description}.`, template.connections)};
};

const pictureOf = moduleArtSrc;

const frameOf = connections => {
    const boxes = [BOARD].concat(connections.map(c => connectionBox(c, c.offsetX || 0, c.offsetY || 0)).filter(Boolean));
    const x = Math.min(...boxes.map(b => b.x)) - MARGIN;
    const y = Math.min(...boxes.map(b => b.y)) - MARGIN;
    return [
        x, y,
        (Math.max(...boxes.map(b => b.x + b.w)) + MARGIN) - x,
        (Math.max(...boxes.map(b => b.y + b.h)) + MARGIN) - y
    ];
};

/** The board with the parts of one project plugged in. A picture: nothing in it can be dragged. */
const BoardPicture = ({connections, label}) => (
    <svg
        className="tb-try-board"
        viewBox={frameOf(connections).join(' ')}
        role="img"
        aria-label={label}
    >
        <SceneDefs />
        <defs>
            <radialGradient id="tryGlow">
                <stop offset="0%" stopColor="#FFD36B" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#F2B33D" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#F2B33D" stopOpacity="0" />
            </radialGradient>
        </defs>
        <BoardArt connected={portLinks(connections, K)} />
        {connections.map((conn, index) => {
            const port = portById(conn.portId);
            if (!port || !hasModuleArt(conn.moduleId, port)) {
                return null;
            }
            const from = portPosition(port);
            const at = artPlacement(conn.moduleId, port, from, conn.offsetX || 0, conn.offsetY || 0);
            const [x, y, width, height] = (MODULE_ART[conn.moduleId] || MODULE_ART.drv8833).box;
            const def = moduleById(conn.moduleId);
            return (
                <g
                    className="tb-try-part"
                    key={conn.id}
                    style={{animationDelay: `${0.15 + (index * 0.35)}s`}}
                >
                    <Rj11Cable
                        x1={from.cableX}
                        y1={from.cableY}
                        x2={at.jack.x}
                        y2={at.jack.y}
                        handleX={(from.cableX + at.jack.x) / 2}
                        handleY={(from.cableY + at.jack.y) / 2}
                        color={port.signal === 'analog' ? K.analog : K.digital}
                        connectionId={conn.id}
                        onBendStart={noop}
                    />
                    <g
                        transform={`translate(${at.cx}, ${at.cy}) rotate(${at.rotation})`}
                        filter="url(#cardShadow)"
                    >
                        <image
                            xlinkHref={moduleArtSrc(conn.moduleId)}
                            x={x}
                            y={y}
                            width={width}
                            height={height}
                            preserveAspectRatio="none"
                        />
                    </g>
                    {def.dir === 'in' ? null : (
                        <circle
                            className="tb-try-glow"
                            cx={at.cx + (conn.moduleId === 'led' && port.side === 'right' ? at.boxW * 0.24 : 0)}
                            cy={at.cy}
                            r={Math.min(at.boxW, at.boxH) * 0.85}
                            fill="url(#tryGlow)"
                        />
                    )}
                </g>
            );
        })}
    </svg>
);

BoardPicture.propTypes = {
    connections: PropTypes.arrayOf(PropTypes.object).isRequired, // eslint-disable-line react/forbid-prop-types
    label: PropTypes.string.isRequired
};

export {BoardPicture, fromTemplate, fromWish, pictureOf};
