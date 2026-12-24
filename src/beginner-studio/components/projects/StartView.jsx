import React, {useMemo, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {readBox, writeBox} from '../../domain/autosave';
import {BOX_PARTS, makeable, quickStartTemplates} from '../../domain/box';
import PartPicture from '../shared/PartPicture.jsx';
import WishBox from '../wish/WishBox.jsx';

import ProjectCard from './ProjectCard.jsx';

const SHOWN = 3;

const PartTile = ({mod, on, onToggle, K}) => (
    <button
        type="button"
        role="checkbox"
        aria-checked={on}
        title={mod.description}
        onClick={onToggle}
        style={{
            borderRadius: 16,
            border: `2px solid ${on ? K.ink : K.border}`,
            background: on ? K.lilac : K.panel,
            color: K.text,
            padding: '8px 4px 9px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 4,
            fontSize: 14,
            fontWeight: 700,
            lineHeight: 1.2,
            cursor: 'pointer',
            position: 'relative'
        }}
    >
        <PartPicture id={mod.id} width={76} height={48} />
        {mod.name}
        {on ? (
            <span
                aria-hidden="true"
                style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    background: K.green,
                    color: K.onAccent,
                    fontSize: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                {'✓'}
            </span>
        ) : null}
    </button>
);

/** Where a new project starts: tick what is in the box, then pick something it can make. */
const StartView = () => {
    const {K, user, newProject, setShowProjectLibrary} = useStudio();
    const email = user && user.email;
    const [box, setBox] = useState(() => readBox(email));
    const mine = useMemo(() => makeable(box), [box]);
    const shown = (box.length ? mine : quickStartTemplates()).slice(0, SHOWN);

    const toggle = id => {
        const next = box.indexOf(id) === -1 ? box.concat([id]) : box.filter(x => x !== id);
        setBox(next);
        writeBox(email, next);
    };

    let title = 'Good first projects';
    if (box.length) {
        title = mine.length ? 'You can make these now' : 'Nothing ready-made for just these parts yet';
    }
    const linkStyle = {border: 'none', background: 'transparent', color: K.accent, fontSize: 15, fontWeight: 700, padding: '8px 4px', cursor: 'pointer'};

    return (
        <main aria-label="Start a project" style={{flex: 1, minHeight: 0, overflowY: 'auto', background: K.bg}}>
            <div style={{maxWidth: 1240, margin: '0 auto', padding: '22px 28px 36px'}}>
                <WishBox />
                <h1 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 32, fontWeight: 700, lineHeight: 1.15, letterSpacing: '-0.01em'}}>
                    {'What’s in your box?'}
                </h1>
                <p style={{margin: '4px 0 16px', fontSize: 17, color: K.sub}}>
                    {'Tick your parts and we’ll show what you can make with them.'}
                </p>
                <div
                    role="group"
                    aria-label="Your parts"
                    style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(124px, 1fr))', gap: 10, marginBottom: 24}}
                >
                    {BOX_PARTS.map(mod => (
                        <PartTile key={mod.id} mod={mod} on={box.indexOf(mod.id) !== -1} onToggle={() => toggle(mod.id)} K={K} />
                    ))}
                </div>

                <div style={{display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: '0 14px', marginBottom: 10}}>
                    <h2 style={{margin: 0, fontFamily: K.fontDisplay, fontSize: 22, fontWeight: 700}}>{title}</h2>
                    {mine.length > SHOWN ? (
                        <button type="button" onClick={() => setShowProjectLibrary('box')} style={linkStyle}>
                            {`See all ${mine.length} for your parts`}
                        </button>
                    ) : null}
                    <button type="button" onClick={() => setShowProjectLibrary(true)} style={linkStyle}>
                        {'See all projects'}
                    </button>
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 18, padding: '0 4px 6px 0'}}>
                    {shown.map(tpl => <ProjectCard key={tpl.id} template={tpl} />)}
                    <button
                        type="button"
                        onClick={newProject}
                        style={{
                            minHeight: 120,
                            maxWidth: shown.length ? null : 420,
                            border: `2px dashed ${K.accent}`,
                            borderRadius: 18,
                            background: 'transparent',
                            color: K.accent,
                            fontSize: 17,
                            fontWeight: 700,
                            cursor: 'pointer'
                        }}
                    >
                        {'+ Start with an empty board'}
                    </button>
                </div>
            </div>
        </main>
    );
};

export default StartView;
