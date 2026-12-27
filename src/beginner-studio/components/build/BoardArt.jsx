import React from 'react';

import {BOARD_ART} from '../../assets/hub';
import board from '../../domain/board';
import {HUB_SCALE, LEDS, TRACES} from '../../domain/boardLayout';
import {BOARD} from '../../domain/ports';

/** Top-down board: the exported artwork plus the parts that animate, in world units from the board's corner. */

const hexOf = led => led.color.replace('#', '');
const LED_HEXES = LEDS.map(hexOf).filter((hex, i, all) => all.indexOf(hex) === i);

const ledAnimation = (led, anyLinked) => {
    if (led.mode === 'heartbeat') {
        return 'tbBeat 1.4s ease-in-out infinite';
    }
    if (led.mode === 'activity' && anyLinked) {
        return 'tbDotBlink 0.9s ease-in-out infinite';
    }
    return null;
};

const BoardDefs = () => (
    <defs>
        {LED_HEXES.map(hex => (
            <radialGradient
                key={hex}
                id={`baGlow-${hex}`}
            >
                <stop offset="0%" stopColor={`#${hex}`} stopOpacity="0.7" />
                <stop offset="35%" stopColor={`#${hex}`} stopOpacity="0.3" />
                <stop offset="100%" stopColor={`#${hex}`} stopOpacity="0" />
            </radialGradient>
        ))}
    </defs>
);

/** Live links (hub units): tint the jack's traces and, with power, run a pulse in the direction data flows. */
const LiveTraces = ({connected, powered}) => TRACES
    .filter(t => connected[t.id])
    .map(t => {
        const link = connected[t.id];
        return (
            <g key={`live-${t.id}`} fill="none" strokeLinecap="round">
                {t.lines.map(line => (
                    <React.Fragment key={line.d}>
                        <path
                            d={line.d}
                            stroke={link.color}
                            strokeWidth={4}
                            opacity={0.5}
                        />
                        {powered ? (
                            <path
                                d={link.dir === 'in' ? line.d : line.reverse}
                                pathLength={100}
                                stroke={link.color}
                                strokeWidth={7}
                                strokeDasharray="12 100"
                                className="tb-trace-pulse"
                                style={{animation: 'tbTrace 1.6s linear infinite'}}
                            />
                        ) : null}
                    </React.Fragment>
                ))}
            </g>
        );
    });

/** Glow over each status LED that is on (hub units); the artwork has the LED bodies. */
const LedGlows = ({links}) => LEDS.map(led => {
    const anyLinked = Object.keys(links).length > 0;
    if (led.mode === 'off' || (led.mode === 'part' && !links[led.port])) {
        return null;
    }
    const animation = ledAnimation(led, anyLinked);
    const idle = led.mode === 'activity' && !anyLinked;
    return (
        <circle
            key={led.ref}
            cx={led.x}
            cy={led.y}
            r={led.mode === 'part' ? 34 : 16}
            fill={`url(#baGlow-${hexOf(led)})`}
            opacity={idle ? 0.25 : 1}
            className={animation ? 'tb-led-beat' : null}
            style={animation ? {animation} : null}
        />
    );
});

/** The board's top face: artwork, live traces and LED glows. Also the CSS 3D board's top face. */
const BoardTop = ({connected, powered = true}) => {
    const links = connected || {};
    const [x, y, w, h] = BOARD_ART.box;
    return (
        <g>
            <BoardDefs />
            <image
                xlinkHref={BOARD_ART.src}
                x={x}
                y={y}
                width={w}
                height={h}
                preserveAspectRatio="none"
            />
            <g transform={`scale(${HUB_SCALE})`}>
                <LiveTraces connected={links} powered={powered} />
                {powered ? <LedGlows links={links} /> : null}
            </g>
        </g>
    );
};

/** Flat board for the edit view: PCB edge with its shadow, then the top. Its lights are on while it has power. */
const BoardArt = ({connected, powered}) => (
    <g transform={`translate(${BOARD.x}, ${BOARD.y})`}>
        <rect
            x={2}
            y={5}
            width={BOARD.w}
            height={BOARD.h}
            rx={BOARD.r}
            fill={board.drawing.colors.edge}
            filter="url(#boardShadow)"
        />
        <BoardTop connected={connected} powered={powered} />
    </g>
);

export {BoardTop};
export default BoardArt;
