import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import board from '../../domain/board';
import {hasBle, hasCloud} from '../../domain/cloud';
import {MODULES, moduleById} from '../../domain/modules';
import {canRepeat, partName} from '../../domain/partCopies';
import {boardHasPart, portById} from '../../domain/ports';
import PartPicture from '../shared/PartPicture.jsx';

const FILTERS = [
    {id: 'all', label: 'All', categories: null},
    {id: 'sense', label: 'Sense', title: 'Parts that feel, hear or measure things', categories: ['sensor', 'input']},
    {id: 'do', label: 'Do', title: 'Parts that light up, move or show things', categories: ['output']},
    {id: 'cloud', label: 'Cloud', title: 'Talk to your phone over WiFi', categories: ['cloud']}
];

const describe = mod => [mod.description, board.notes[mod.id]].filter(Boolean).join('. ');

const filterById = id => FILTERS.find(f => f.id === id) || FILTERS[0];

/** Why a part cannot be picked right now (shown instead of its description), or null. */
const unavailableReason = (mod, cloudOn, bleOn) => {
    if (cloudOn && mod.id === 'ble') {
        return 'Not available with Cloud';
    }
    if (bleOn && mod.id === 'cloud') {
        return 'Remove Bluetooth to use Cloud';
    }
    return null;
};

const FilterPill = ({active, label, title, onClick, K}) => (
    <button
        type="button"
        title={title}
        aria-pressed={active}
        onClick={onClick}
        style={{
            border: `1.5px solid ${active ? K.accent : K.border}`,
            borderRadius: 999,
            padding: '0 12px',
            minHeight: 34,
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            background: active ? K.accent : K.panel,
            color: active ? K.onAccent : K.sub
        }}
    >
        {label}
    </button>
);

const Title = ({K, children}) => (
    <h2 style={{margin: '0 0 10px', fontFamily: K.fontDisplay, fontSize: 17, fontWeight: 700, color: K.text}}>{children}</h2>
);

const Words = ({K, name, tech}) => (
    <span style={{flex: 1, minWidth: 0}}>
        <span style={{display: 'block', fontSize: 15, fontWeight: 700, lineHeight: 1.25, color: K.text}}>{name}</span>
        {tech ? <span style={{display: 'block', fontSize: 13, lineHeight: 1.3, color: K.dim}}>{tech}</span> : null}
    </span>
);

const rowStyle = K => ({
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    minHeight: 60,
    padding: '6px 10px',
    marginBottom: 8,
    borderRadius: 14,
    border: `1.5px solid ${K.border}`,
    background: K.panel,
    textAlign: 'left'
});

/** A part that is on the board: where it is plugged in, and the way to take it out. */
const PluggedRow = ({conn, connections, onRemove, K}) => {
    const mod = moduleById(conn.moduleId);
    const port = portById(conn.portId);
    if (!mod || !port) {
        return null;
    }
    const name = partName(conn, connections);
    return (
        <li style={Object.assign(rowStyle(K), {paddingRight: 4})}>
            <PartPicture id={mod.id} />
            <Words K={K} name={name} />
            <span
                title={port.about}
                style={{
                    fontSize: 14,
                    fontWeight: 700,
                    background: K.greenSoft,
                    color: K.greenText,
                    borderRadius: 8,
                    padding: '4px 9px',
                    whiteSpace: 'nowrap'
                }}
            >
                {port.id === 'ONBOARD' ? 'Built in' : port.label}
            </span>
            <button
                type="button"
                aria-label={`Remove the ${name}`}
                title="Take it off the board, with its blocks"
                onClick={() => onRemove(conn.id)}
                style={{border: 'none', background: 'transparent', color: K.dim, width: 30, height: 36, fontSize: 20, lineHeight: 1, cursor: 'pointer', borderRadius: 8}}
            >
                {'×'}
            </button>
        </li>
    );
};

const PartRow = ({mod, count, unavailable, selected, onSelect, K}) => {
    let tip = describe(mod);
    if (unavailable) {
        tip = unavailable;
    } else if (count > 0) {
        tip = `${count} on the board. Pick it to add another.`;
    }
    return (
        <button
            type="button"
            className="tb-lift"
            aria-pressed={selected}
            aria-label={`${mod.name}: ${tip}`}
            title={tip}
            // An unavailable part still answers, so the board can say why.
            onClick={() => onSelect(mod.id)}
            style={Object.assign(rowStyle(K), {
                border: `1.5px solid ${selected ? K.ink : K.border}`,
                background: selected ? K.lilac : K.panel,
                boxShadow: selected ? K.shadowSmall : 'none',
                cursor: unavailable ? 'not-allowed' : 'pointer',
                opacity: unavailable ? 0.6 : 1
            })}
        >
            <PartPicture id={mod.id} muted={Boolean(unavailable)} />
            <Words K={K} name={mod.name} tech={unavailable || mod.tech} />
        </button>
    );
};

const ComponentShelf = () => {
    const {categoryFilter, setCategoryFilter, selectedModule, selectModule, connections, disconnect, K} = useStudio();

    const used = {};
    connections.forEach(c => {
        used[c.moduleId] = (used[c.moduleId] || 0) + 1;
    });

    const cloudOn = hasCloud(connections);
    const bleOn = hasBle(connections);
    const filter = filterById(categoryFilter);
    const list = MODULES.filter(m => boardHasPart(m) && (!used[m.id] || canRepeat(m)) &&
        (!filter.categories || filter.categories.indexOf(m.category) !== -1));

    return (
        <aside
            className="tb-side"
            style={{
                flexShrink: 0,
                height: '100%',
                background: K.panel,
                borderRight: `1.5px solid ${K.border}`,
                overflowY: 'auto',
                overflowX: 'hidden',
                padding: 16
            }}
        >
            {connections.length ? (
                <React.Fragment>
                    <Title K={K}>{'In this project'}</Title>
                    <ul style={{listStyle: 'none', margin: '0 0 18px', padding: 0}}>
                        {connections.map(conn => (
                            <PluggedRow key={conn.id} conn={conn} connections={connections} onRemove={disconnect} K={K} />
                        ))}
                    </ul>
                </React.Fragment>
            ) : null}
            <Title K={K}>{'Add a part'}</Title>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12}}>
                {FILTERS.map(f => (
                    <FilterPill
                        key={f.id}
                        active={filter.id === f.id}
                        label={f.label}
                        title={f.title}
                        onClick={() => setCategoryFilter(f.id)}
                        K={K}
                    />
                ))}
            </div>
            {list.map(mod => (
                <PartRow
                    key={mod.id}
                    mod={mod}
                    count={used[mod.id] || 0}
                    unavailable={unavailableReason(mod, cloudOn, bleOn)}
                    selected={selectedModule === mod.id}
                    onSelect={selectModule}
                    K={K}
                />
            ))}
            {list.length ? null : <p style={{margin: 0, fontSize: 14, color: K.dim}}>{'All of these are on your board already.'}</p>}
        </aside>
    );
};

export default ComponentShelf;
