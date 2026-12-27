import React from 'react';

import {moduleById} from '../../domain/modules';
import {compatibilityHint, portColor} from '../../domain/ports';
import {useStudio} from '../../context/StudioContext.jsx';
import {JackArt, PortLabel, jackTransform, labelCenter} from './JackArt.jsx';

const portTitle = (port, {occupied, compatible, dimmed, moduleDef}) => {
    if (occupied) {
        return `${port.label} is in use`;
    }
    if (compatible) {
        return moduleDef ? `Plug the ${moduleDef.name} into ${port.label}` : `Plug into ${port.label}`;
    }
    return compatibilityHint(port, dimmed ? moduleDef : null);
};

const Port = ({
    port,
    pos,
    occupied,
    compatible,
    dimmed,
    unused,
    flashing,
    onClick
}) => {
    const {K, selectedModule} = useStudio();
    const color = portColor(port, K);
    const opacity = occupied || compatible ? 1 : (dimmed ? 0.2 : (unused ? 0.35 : 0.92));
    const moduleDef = selectedModule ? moduleById(selectedModule) : null;
    // Its name shows while it is in use, fits the part in hand, or is pointed at.
    const quiet = !occupied && !compatible;
    const title = unused ? `No part for ${port.label} yet` : portTitle(port, {occupied, compatible, dimmed, moduleDef});
    const fp = pos.footprint;
    const onboard = port.kind === 'onboard';
    const label = labelCenter(port, pos, occupied);
    const handlers = {
        style: {cursor: compatible ? 'pointer' : (dimmed || unused ? 'not-allowed' : 'grab')},
        onPointerDown: e => e.stopPropagation(),
        onClick: e => {
            e.stopPropagation();
            onClick();
        }
    };
    const flash = flashing ? (
        <circle cx={fp.x + (fp.w / 2)} cy={fp.y + (fp.d / 2)} r={14} fill="none" stroke={color} strokeWidth={2.4}>
            <animate attributeName="r" from="12" to={onboard ? 48 : 30} dur="0.4s" fill="freeze" />
            <animate attributeName="opacity" from="1" to="0" dur="0.4s" fill="freeze" />
        </circle>
    ) : null;

    if (onboard) {
        const lit = compatible || occupied;
        return (
            <g opacity={opacity} className="tb-port">
                <g {...handlers}>
                    <title>{title}</title>
                    <rect
                        className={quiet ? 'tb-quiet' : null}
                        x={fp.x - 4}
                        y={fp.y - 4}
                        width={fp.w + 8}
                        height={fp.d + 8}
                        rx={6}
                        fill="transparent"
                        stroke={color}
                        strokeWidth={lit ? 2.4 : 1.2}
                        strokeDasharray={lit ? null : '5 4'}
                        opacity={lit ? 0.9 : 0.6}
                        filter={compatible ? 'url(#cableGlow)' : null}
                    >
                        {compatible ? (
                            <animate attributeName="opacity" values="0.4;1;0.4" dur="1s" repeatCount="indefinite" />
                        ) : null}
                    </rect>
                    {flash}
                </g>
                <PortLabel port={port} cx={label.cx} cy={label.cy} color={color} K={K} quiet={quiet} />
            </g>
        );
    }

    return (
        <g opacity={opacity} className="tb-port">
            <g {...handlers}>
                <title>{title}</title>
                <rect x={fp.x - 8} y={fp.y - 8} width={fp.w + 16} height={fp.d + 16} fill="transparent" />
                {compatible ? (
                    <rect
                        x={fp.x - 5}
                        y={fp.y - 5}
                        width={fp.w + 10}
                        height={fp.d + 10}
                        rx={9}
                        fill="none"
                        stroke={color}
                        strokeWidth={2.4}
                        opacity={0.85}
                        filter="url(#cableGlow)"
                    >
                        <animate attributeName="opacity" values="0.4;1;0.4" dur="1s" repeatCount="indefinite" />
                    </rect>
                ) : null}
                {flash}
                <g transform={jackTransform(pos)}>
                    <JackArt gid={`sock-${port.id}`} D={pos.D} Wd={pos.Wd} color={color} occupied={occupied} />
                </g>
            </g>
            <PortLabel port={port} cx={label.cx} cy={label.cy} color={color} K={K} quiet={quiet} />
        </g>
    );
};

export {portTitle};
export default Port;
