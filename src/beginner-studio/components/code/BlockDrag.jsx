import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import ModuleIcon from '../shared/ModuleIcon.jsx';

// Less than this is still a click.
const START_PX = 6;
// This close to the top or bottom of the program, it scrolls.
const EDGE_PX = 48;
const CONTROLS = 'input, select, textarea, button, a, label';

const BlockDragContext = createContext({drag: null, grab: () => {}});

const useBlockDrag = () => useContext(BlockDragContext);

/**
 * Where a block would land: in the lane under the pointer, in front of the first block whose middle
 * is below it.
 * @param {number} x pointer
 * @param {number} y pointer
 * @param {?string} movingId the block that is moved, null for a new one
 * @returns {?object} {parentId, branch, beforeId}, null outside the program
 */
const spotAt = (x, y, movingId) => {
    const hit = document.elementFromPoint(x, y);
    const program = hit && hit.closest('[data-program]');
    if (!program) {
        return null;
    }
    let lane = hit.closest('[data-lane]') || program.querySelector('[data-lane]');
    const moving = movingId && program.querySelector(`[data-block="${movingId}"]`);
    if (lane && moving && moving.contains(lane)) {
        lane = moving.parentNode.closest('[data-lane]');
    }
    if (!lane) {
        return {parentId: null, branch: 'children', beforeId: null};
    }
    const next = Array.from(lane.children).find(el => {
        if (!el.hasAttribute('data-block') || el === moving) {
            return false;
        }
        const box = el.getBoundingClientRect();
        return y < box.top + (box.height / 2);
    });
    return {
        parentId: lane.getAttribute('data-lane') || null,
        branch: lane.getAttribute('data-branch') || 'children',
        beforeId: next ? next.getAttribute('data-block') : null
    };
};

const sameSpot = (a, b) => a === b || Boolean(a && b &&
    a.parentId === b.parentId && a.branch === b.branch && a.beforeId === b.beforeId);

const scrollBy = (box, y) => {
    const up = box.top + EDGE_PX - y;
    const down = y - (box.bottom - EDGE_PX);
    if (up > 0) {
        return -Math.min(14, up / 3);
    }
    return down > 0 ? Math.min(14, down / 3) : 0;
};

const place = d => `translate(${Math.round(d.x) + 10}px, ${Math.round(d.y) + 6}px) rotate(-2deg)`;

/** Drags blocks from the list into the program and around in it, with a mouse, pen or finger. */
const BlockDragProvider = ({children}) => {
    const {addBlock, moveBlock} = useStudio();
    const [drag, setDrag] = useState(null);
    const live = useRef(null);
    const chip = useRef(null);
    const actions = useRef({});
    actions.current = {addBlock, moveBlock};

    const look = useCallback(() => {
        const d = live.current;
        const spot = spotAt(d.x, d.y, d.what.uid);
        if (chip.current) {
            chip.current.style.transform = place(d);
        }
        if (!sameSpot(spot, d.spot)) {
            d.spot = spot;
            setDrag(prev => prev && Object.assign({}, prev, {spot}));
        }
    }, []);

    const end = useCallback(drop => {
        const d = live.current;
        if (!d) {
            return;
        }
        live.current = null;
        d.stop();
        if (!d.on) {
            return;
        }
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
        setDrag(null);
        if (!drop) {
            return;
        }
        // Letting go over the block it came from is not a click on it.
        const noClick = e => {
            e.stopPropagation();
            e.preventDefault();
        };
        window.addEventListener('click', noClick, true);
        setTimeout(() => window.removeEventListener('click', noClick, true), 0);
        if (d.spot && d.what.uid) {
            actions.current.moveBlock(d.what.uid, d.spot);
        } else if (d.spot) {
            actions.current.addBlock(d.what.type, d.what.extras, d.spot);
        }
    }, []);

    useEffect(() => () => end(false), [end]);

    /** For onPointerDown. what is {uid} to move a block, {type, extras} for a new one; meta is how it looks. */
    const grab = useCallback((event, what, meta) => {
        const isNew = !what.uid;
        if (live.current || event.button > 0 || event.isPrimary === false ||
            (!isNew && event.target.closest(CONTROLS))) {
            return;
        }
        // A finger on a block scrolls the program; only the dots drag it.
        if (!isNew && event.pointerType === 'touch' && !event.target.closest('.tb-grip')) {
            return;
        }
        event.stopPropagation();
        let frame = 0;
        const d = {what, x: event.clientX, y: event.clientY, spot: null, on: false};
        const from = {x: d.x, y: d.y};
        const roll = () => {
            const program = document.querySelector('[data-program]');
            const box = program && program.getBoundingClientRect();
            const by = box && d.x > box.left && d.x < box.right ? scrollBy(box, d.y) : 0;
            if (by) {
                program.scrollTop += by;
                look();
            }
            frame = requestAnimationFrame(roll);
        };
        const onMove = e => {
            d.x = e.clientX;
            d.y = e.clientY;
            if (!d.on) {
                const aside = Math.abs(d.x - from.x);
                const along = Math.abs(d.y - from.y);
                // In the list, a finger that goes up or down is scrolling.
                if (aside + along < START_PX || (isNew && e.pointerType === 'touch' && along > aside)) {
                    return;
                }
                d.on = true;
                document.body.style.userSelect = 'none';
                document.body.style.cursor = 'grabbing';
                setDrag({what, meta, spot: null});
                frame = requestAnimationFrame(roll);
            }
            look();
        };
        const onUp = () => end(true);
        const onCancel = () => end(false);
        const onKey = e => {
            if (e.key === 'Escape') {
                end(false);
            }
        };
        d.stop = () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onCancel);
            window.removeEventListener('blur', onCancel);
            window.removeEventListener('keydown', onKey);
        };
        live.current = d;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        window.addEventListener('blur', onCancel);
        window.addEventListener('keydown', onKey);
    }, [look, end]);

    const value = useMemo(() => ({drag, grab}), [drag, grab]);

    return (
        <BlockDragContext.Provider value={value}>
            {children}
            {drag ? (
                <div
                    ref={chip}
                    aria-hidden
                    style={{
                        position: 'fixed',
                        left: 0,
                        top: 0,
                        zIndex: 60,
                        pointerEvents: 'none',
                        transform: live.current ? place(live.current) : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 14px 9px 10px',
                        borderRadius: 12,
                        background: drag.meta.color,
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                        boxShadow: '0 10px 24px rgba(0,0,0,0.35)'
                    }}
                >
                    {drag.meta.iconId ? <ModuleIcon id={drag.meta.iconId} color="#fff" size={15} /> : null}
                    {drag.meta.label}
                </div>
            ) : null}
        </BlockDragContext.Provider>
    );
};

/** The bright line that shows where the block goes. */
const DropLine = ({K, top}) => (
    <div
        aria-hidden
        data-drop-line
        style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top,
            height: 6,
            borderRadius: 3,
            background: K.accent,
            boxShadow: `0 0 0 3px ${K.accent}44`,
            pointerEvents: 'none',
            zIndex: 4
        }}
    />
);

export {BlockDragProvider, DropLine, useBlockDrag};
