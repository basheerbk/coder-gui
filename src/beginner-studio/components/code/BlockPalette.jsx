import React from 'react';

import {paletteChipMeta} from '../../domain/blockMeta';
import {useStudio} from '../../context/StudioContext.jsx';
import {buildSensorOptions, ifParamsFor} from '../../domain/condition';
import {CONTROL_BLOCKS, moduleById} from '../../domain/modules';
import {copyTag, partName} from '../../domain/partCopies';
import {SILENT_READS} from '../../domain/sensorReads';
import {useBlockDrag} from './BlockDrag.jsx';
import EmptyState from '../shared/EmptyState.jsx';
import ModuleIcon from '../shared/ModuleIcon.jsx';

const MiniNode = ({color, iconId, label, onClick, onGrab, K}) => (
    <button
        type="button"
        className="tb-lift"
        title="Drag it into your program, or click to add it at the end"
        onClick={onClick}
        onPointerDown={onGrab}
        style={{
            width: '100%',
            textAlign: 'left',
            marginBottom: 8,
            border: `2px solid ${K.ink}`,
            borderRadius: 14,
            padding: '7px 12px',
            cursor: 'grab',
            // A finger still scrolls the list up and down; sideways drags the block.
            touchAction: 'pan-y',
            background: color,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            minHeight: 46,
            color: '#fff',
            fontSize: 15,
            fontWeight: 700,
            lineHeight: 1.25
        }}
    >
        <ModuleIcon id={iconId} color="#fff" size={18} />
        <span style={{minWidth: 0}}>{label}</span>
    </button>
);

const GroupTitle = ({K, children}) => (
    <h2 style={{margin: '0 0 8px', fontFamily: K.fontDisplay, fontSize: 17, fontWeight: 700, color: K.text}}>{children}</h2>
);

// The blocks that belong to no part, in the order a beginner meets them.
const OWN_GROUPS = [
    {title: 'Time and logic', types: ['wait', 'if_then', 'repeat']},
    {title: 'Board messages', types: ['serial_print', 'serial_var']}
];

const BlockPalette = () => {
    const {
        connections,
        ai,
        addBlock,
        addTarget,
        setAddTarget,
        setView,
        K
    } = useStudio();
    const {grab} = useBlockDrag();

    const sensorOptions = buildSensorOptions(connections);
    const groups = connections.map(conn => {
        const mod = moduleById(conn.moduleId);
        if (!mod) {
            return null;
        }
        const buttons = [];
        const tag = copyTag(conn, connections);
        // Sensors are used through an If block that reads them; no separate "read" step.
        sensorOptions.filter(opt => opt.cid === conn.id).forEach(opt => {
            const label = opt.boolean ?
                `When ${opt.label.toLowerCase()} ${opt.phrase}` :
                `If ${opt.label.toLowerCase()} is…`;
            buttons.push({
                key: `${conn.id}_if_${opt.id}`,
                meta: paletteChipMeta('if_then', {label, moduleId: mod.id}),
                type: 'if_then',
                extras: {params: ifParamsFor(opt)}
            });
        });
        (mod.actions || []).filter(action => SILENT_READS.indexOf(action.type) === -1).forEach(action => {
            buttons.push({
                key: `${conn.id}_${action.type}`,
                meta: paletteChipMeta(action.type, {moduleId: mod.id, tag}),
                type: action.type,
                extras: {cid: conn.id, params: Object.assign({}, action.params || {})}
            });
        });
        return buttons.length ? {key: conn.id, mod, name: partName(conn, connections), buttons} : null;
    }).filter(Boolean);
    // The AI's answer, and where the camera sees it. The block itself offers up-down and size too.
    const smart = buildSensorOptions(connections, ai).filter(opt => opt.ai || opt.id === 'cameraX');
    if (smart.length) {
        groups.push({
            key: 'ai',
            mod: {id: 'ai', name: 'Edge AI'},
            buttons: smart.map(opt => {
                const label = opt.ai ?
                    (opt.label === 'Camera' ? 'If the camera sees…' : 'If the AI thinks it is…') :
                    `If ${opt.label.toLowerCase()} is…`;
                return {
                    key: opt.ai ? 'ai_if' : 'ai_place',
                    meta: Object.assign(paletteChipMeta('if_then', {label}), {iconId: 'ai'}),
                    type: 'if_then',
                    extras: {params: ifParamsFor(opt)}
                };
            })
        });
    }

    return (
        <aside
            className="tb-side"
            style={{
                flexShrink: 0,
                background: K.panel,
                borderRight: `1.5px solid ${K.border}`,
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0
            }}
        >
            {addTarget ? (
                <div
                    role="status"
                    style={{
                        margin: '16px 16px 0',
                        padding: '10px 12px',
                        borderRadius: 10,
                        background: `${K.accent}1f`,
                        border: `1px solid ${K.accent}66`,
                        color: K.text,
                        fontSize: 14,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                    }}
                >
                    <span style={{flex: 1}}>
                        {addTarget.branch === 'else' ? 'Next block goes in “otherwise”' : 'Next block goes inside'}
                    </span>
                    <button
                        type="button"
                        onClick={() => setAddTarget(null)}
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: K.accent,
                            fontSize: 14,
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: 0
                        }}
                    >
                        {'Cancel'}
                    </button>
                </div>
            ) : null}

            <div style={{overflowY: 'auto', overflowX: 'hidden', padding: 16, flex: 1}}>
                {groups.length ? groups.map(group => (
                    <section key={group.key} style={{marginBottom: 16}}>
                        <GroupTitle K={K}>{group.name || group.mod.name}</GroupTitle>
                        {group.buttons.map(btn => (
                            <MiniNode
                                key={btn.key}
                                color={btn.meta.color}
                                iconId={btn.meta.iconId}
                                label={btn.meta.label}
                                onClick={() => addBlock(btn.type, btn.extras)}
                                onGrab={e => grab(e, {type: btn.type, extras: btn.extras}, btn.meta)}
                                K={K}
                            />
                        ))}
                    </section>
                )) : (
                    <EmptyState
                        title="Add a part first"
                        hint="Go to Build, pick a part, and click a glowing jack. Its blocks appear here."
                        actionLabel="Open Build"
                        onAction={() => setView('build')}
                    />
                )}
                {OWN_GROUPS.map(group => (
                    <section key={group.title} style={{marginBottom: 16}}>
                        <GroupTitle K={K}>{group.title}</GroupTitle>
                        {group.types.map(type => {
                            const ctrl = CONTROL_BLOCKS.find(c => c.type === type);
                            const meta = paletteChipMeta(type);
                            const extras = {params: Object.assign({}, ctrl.params || {})};
                            return (
                                <MiniNode
                                    key={type}
                                    color={meta.color}
                                    iconId={meta.iconId}
                                    label={meta.label}
                                    onClick={() => addBlock(type, extras)}
                                    onGrab={e => grab(e, {type, extras}, meta)}
                                    K={K}
                                />
                            );
                        })}
                    </section>
                ))}
            </div>
        </aside>
    );
};

export default BlockPalette;
