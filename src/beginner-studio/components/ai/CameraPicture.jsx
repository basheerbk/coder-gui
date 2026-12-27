import React, {useEffect, useRef, useState} from 'react';

import {BODY_LINES, BODY_POINTS, HAND_LINES, seenPart} from '../../../lib/vision/points';

const LINES = {hand: HAND_LINES, body: BODY_LINES};
const DARK = '#1D1140';
const LINE = '#FFC63A';
const DOT = '#FFFFFF';

/** The bones of a hand or a body, or a frame around what was found. x and y run from 0 to 1. */
const Drawing = ({look, saw, width, height}) => {
    const at = p => [p.x * width, p.y * height];
    if (saw.points && LINES[look]) {
        const seen = i => look !== 'body' || seenPart(saw.points[i]) > 0.5;
        const thick = Math.max(2.5, width / 80);
        const lines = LINES[look].filter(([a, b]) => seen(a) && seen(b)).map(([a, b]) => at(saw.points[a]).concat(at(saw.points[b])));
        const dots = (look === 'body' ? BODY_POINTS : saw.points.map((p, i) => i)).filter(seen).map(i => at(saw.points[i]));
        return (
            <g strokeLinecap="round">
                {[[DARK, thick * 2], [LINE, thick]].map(([colour, w]) => (
                    <g key={colour} stroke={colour} strokeWidth={w}>
                        {lines.map(([x1, y1, x2, y2], i) => <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />)}
                    </g>
                ))}
                {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={thick * 1.1} fill={DOT} stroke={DARK} strokeWidth={thick / 2} />)}
            </g>
        );
    }
    if (saw.box) {
        const [x, y] = at(saw.box);
        const [w, h] = [saw.box.w * width, saw.box.h * height];
        return (
            <g fill="none">
                <rect x={x} y={y} width={w} height={h} rx="6" stroke={DARK} strokeWidth="6" />
                <rect x={x} y={y} width={w} height={h} rx="6" stroke={LINE} strokeWidth="3" />
            </g>
        );
    }
    return null;
};

/**
 * What the AI sees, turned round like a mirror; only words stay as they are, so that they can be read. When the AI is
 * taught with the whole picture, the square in the middle is all it sees.
 * @param {string} look what it looks for
 * @param {object|null} saw what the eye found last (lib/vision/eye.js)
 */
const CameraPicture = ({K, stream, size, look, saw}) => {
    const video = useRef(null);
    const [ratio, setRatio] = useState(4 / 3);
    useEffect(() => {
        if (video.current) {
            video.current.srcObject = stream || null;
        }
    }, [stream]);
    const width = size;
    const height = look === 'any' ? size : Math.round(size / ratio);
    return (
        <div
            style={{
                position: 'relative',
                width,
                height,
                flex: 'none',
                overflow: 'hidden',
                borderRadius: 14,
                background: K.offSoft,
                transform: look === 'text' ? 'none' : 'scaleX(-1)'
            }}
        >
            <video
                ref={video}
                autoPlay
                muted
                playsInline
                aria-label="What your camera sees"
                onLoadedMetadata={e => {
                    const {videoWidth, videoHeight} = e.target;
                    if (videoWidth && videoHeight) {
                        setRatio(videoWidth / videoHeight);
                    }
                }}
                style={{width: '100%', height: '100%', objectFit: 'cover', display: 'block'}}
            />
            {saw ? (
                <svg aria-hidden="true" data-saw={saw.points ? 'points' : (saw.box ? 'box' : undefined)} width={width} height={height} style={{position: 'absolute', left: 0, top: 0}}>
                    <Drawing look={look} saw={saw} width={width} height={height} />
                </svg>
            ) : null}
        </div>
    );
};

export default CameraPicture;
