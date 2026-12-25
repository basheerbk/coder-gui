import React from 'react';

// The jacks as they sit on the board, and their name chips. Pictures only: Port.jsx makes them clickable.

/** Turns the jack drawing (mouth on its west edge) to face the edge the plug enters from. */
const OPEN_ROTATE = {W: 0, E: 180, N: 90, S: -90};

const labelWidth = port => Math.max(32, (String(port.label).length * 8) + 14);

/** Coloured name chip centred on (cx, cy). */
const PortLabel = ({port, cx, cy, color, K, opacity = 1, quiet = false}) => {
    const chipW = labelWidth(port);
    return (
        <g
            className={quiet ? 'tb-quiet' : null}
            opacity={opacity}
            style={{pointerEvents: 'none'}}
        >
            <rect
                x={cx - (chipW / 2)}
                y={cy - 8}
                width={chipW}
                height={16}
                rx={8}
                fill={K.panel}
                stroke={color}
                strokeWidth={1.4}
                opacity={0.96}
                filter="url(#socketPop)"
            />
            <text
                x={cx}
                y={cy + 4}
                textAnchor="middle"
                fill={color}
                fontSize={11}
                fontWeight={800}
            >
                {port.label}
            </text>
        </g>
    );
};

/** How far a plug reaches in over its jack (Rj11Cable's tab, with a little air). */
const PLUG = 20;

/**
 * Where a port's label chip goes: on the jack's housing or the ESP32's shield can, or below a small part.
 * plugged: a plug lies over the jack's mouth, so the chip sits next to it instead of under it.
 */
const labelCenter = (port, pos, plugged = false) => {
    const fp = pos.footprint;
    const cx = fp.x + (fp.w / 2);
    if (port.kind === 'onboard') {
        return {cx, cy: fp.y + fp.d + (fp.w > labelWidth(port) ? -16 : 14)};
    }
    const cy = fp.y + (fp.d / 2);
    if (plugged) {
        const inward = PLUG + (labelWidth(port) / 2);
        return {cx: pos.open === 'W' ? fp.x + inward : fp.x + fp.w - inward, cy};
    }
    return {cx, cy};
};

/** RJ11 housing seen from above, D deep × Wd across, mouth at x = 0, in its own units. */
const JackArt = ({gid, D, Wd, color, occupied}) => {
    const contactYs = [0, 1, 2, 3, 4, 5].map(i => (Wd * 0.28) + (i * ((Wd * 0.44) / 5)));
    return (
        <g>
            <defs>
                <linearGradient id={`${gid}-body`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#2c2c2c" />
                    <stop offset="100%" stopColor="#0c0c0c" />
                </linearGradient>
            </defs>
            <rect x={2} y={3.5} width={D} height={Wd} rx={3.5} fill="#020617" opacity={0.35} />
            <rect
                width={D}
                height={Wd}
                rx={3.5}
                fill={`url(#${gid}-body)`}
                stroke={occupied ? color : '#000'}
                strokeWidth={occupied ? 2 : 0.8}
                filter="url(#socketPop)"
            />
            <rect x={D - 4.5} y={3} width={2.5} height={Wd - 6} rx={1.2} fill={color} opacity={0.9} />
            <rect width={4} height={Wd} rx={2} fill="#2f2f2f" />
            <rect
                x={4}
                y={Wd * 0.2}
                width={D * 0.6}
                height={Wd * 0.6}
                rx={1.5}
                fill="#050505"
                stroke="#1f1f1f"
                strokeWidth={0.8}
            />
            <rect
                x={D * 0.7}
                y={Wd * 0.12}
                width={D * 0.12}
                height={Wd * 0.76}
                rx={1}
                fill="#151515"
                stroke="#2c2c2c"
                strokeWidth={0.6}
            />
            <line x1={5} y1={1.6} x2={D - 6} y2={1.6} stroke="#3a3a3a" strokeWidth={1} />
            {contactYs.map(cy => (
                <g key={cy}>
                    <path
                        d={`M 6 ${cy} L ${(D * 0.6) - 2} ${cy} L ${D * 0.6} ${cy + 2}`}
                        fill="none"
                        stroke="#b88f37"
                        strokeWidth={1.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <path
                        d={`M 6 ${cy - 0.4} L ${(D * 0.6) - 2} ${cy - 0.4}`}
                        stroke="#f5dc93"
                        strokeWidth={0.5}
                        strokeLinecap="round"
                    />
                </g>
            ))}
        </g>
    );
};

/** Transform that places JackArt (D × Wd) on a footprint, mouth towards `open`. */
const jackTransform = ({footprint: fp, D, Wd, open}) => (
    `translate(${fp.x + (fp.w / 2)}, ${fp.y + (fp.d / 2)}) rotate(${OPEN_ROTATE[open] || 0}) translate(${-D / 2}, ${-Wd / 2})`
);

/** One jack in its place on the board, for a picture of the board. */
const JackPicture = ({port, pos, color, occupied, K}) => {
    const label = labelCenter(port, pos, occupied);
    return (
        <g>
            <g transform={jackTransform(pos)}>
                <JackArt gid={`sock-${port.id}`} D={pos.D} Wd={pos.Wd} color={color} occupied={occupied} />
            </g>
            {occupied ? <PortLabel port={port} cx={label.cx} cy={label.cy} color={color} K={K} /> : null}
        </g>
    );
};

export {JackArt, JackPicture, PortLabel, jackTransform, labelCenter};
