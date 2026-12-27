import React, {useMemo, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {readBox, writeBox} from '../../domain/autosave';
import {BOX_PARTS, makeable, quickStartTemplates} from '../../domain/box';
import buttonStyle from '../shared/buttonStyle';
import PartPicture from '../shared/PartPicture.jsx';
import WishBox from '../wish/WishBox.jsx';

import ProjectCard from './ProjectCard.jsx';

const SHOWN = 3;

const PartTile = ({mod, on, onToggle, K}) => (
    <button
        type="button"
        className="tb-paper"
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

/** Where a new project starts: say what it should do, or pick a ready-made one. The parts show only when asked for. */
const StartView = () => {
    const {K, user, newProject, setShowProjectLibrary} = useStudio();
    const email = user && user.email;
    const [box, setBox] = useState(() => readBox(email));
    const [choosing, setChoosing] = useState(false);
    const mine = useMemo(() => makeable(box), [box]);
    const shown = (box.length ? mine : quickStartTemplates()).slice(0, SHOWN);
    const more = mine.length > SHOWN;

    const toggle = id => {
        const next = box.indexOf(id) === -1 ? box.concat([id]) : box.filter(x => x !== id);
        setBox(next);
        writeBox(email, next);
    };

    let title = 'Or pick a project';
    if (box.length) {
        title = mine.length ? 'You can make these' : 'Nothing ready-made for just these parts yet';
    }
    let partsLabel = box.length ? `Your parts (${box.length})` : 'Choose by your parts';
    if (choosing) {
        partsLabel = 'Done';
    }
    const heading = {margin: 0, fontFamily: K.fontDisplay, fontSize: 20, fontWeight: 700};
    const linkStyle = {border: 'none', background: 'transparent', color: K.accent, fontFamily: 'inherit', fontSize: 16, fontWeight: 700, padding: '8px 4px', cursor: 'pointer'};

    return (
        <main aria-label="Start a project" style={{flex: 1, minHeight: 0, overflowY: 'auto', background: K.bg}}>
            <div style={{maxWidth: 920, margin: '0 auto', padding: 'clamp(28px, 7vh, 72px) 28px 40px'}}>
                <WishBox />
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px 14px', marginBottom: 14}}>
                    <h2 style={heading}>{choosing ? 'What’s in your box?' : title}</h2>
                    <button
                        type="button"
                        aria-expanded={choosing}
                        aria-controls="tb-parts"
                        onClick={() => setChoosing(!choosing)}
                        style={buttonStyle(K, 'quiet', false, true)}
                    >
                        {partsLabel}
                    </button>
                </div>
                <div id="tb-parts">
                    {choosing ? (
                        <React.Fragment>
                            <div
                                role="group"
                                aria-label="What’s in your box?"
                                style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 8, marginBottom: 26}}
                            >
                                {BOX_PARTS.map(mod => (
                                    <PartTile key={mod.id} mod={mod} on={box.indexOf(mod.id) !== -1} onToggle={() => toggle(mod.id)} K={K} />
                                ))}
                            </div>
                            <h2 style={Object.assign({}, heading, {marginBottom: 14})}>{title}</h2>
                        </React.Fragment>
                    ) : null}
                </div>
                <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 18, padding: '0 4px 6px 0'}}>
                    {shown.map(tpl => <ProjectCard key={tpl.id} template={tpl} />)}
                </div>
                <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 28px', marginTop: 18}}>
                    <button type="button" onClick={() => setShowProjectLibrary(more ? 'box' : true)} style={linkStyle}>
                        {more ? `See all ${mine.length} for your parts` : 'See all projects'}
                    </button>
                    <button type="button" onClick={newProject} style={linkStyle}>
                        {'Start with an empty board'}
                    </button>
                </div>
            </div>
        </main>
    );
};

export default StartView;
