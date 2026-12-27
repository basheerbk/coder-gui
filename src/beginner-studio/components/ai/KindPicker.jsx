import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {AI_KINDS, kindProblem, sensorInputs} from '../../domain/ai/aiKinds';
import {TEMPLATES} from '../../domain/templates';
import ProjectCard from '../projects/ProjectCard.jsx';
import PartPicture from '../shared/PartPicture.jsx';

const AI_PROJECTS = TEMPLATES.filter(t => t.ai);

/** What the board could learn from: the parts that are plugged in, or the ones that suit it. */
const picturesFor = (kind, inputs) => {
    if (kind === 'motion') {
        return ['mpu6050'];
    }
    const ids = inputs.map(i => i.mod.id).filter((id, i, all) => all.indexOf(id) === i);
    return (ids.length ? ids : ['ultra', 'ldr']).slice(0, 3);
};

const partsLine = (kind, missing, inputs) => {
    if (kind === 'camera') {
        return 'No part needed: your laptop does the looking';
    }
    if (kind === 'motion') {
        return missing ? 'Studio adds the motion sensor for you' : '✓ The motion sensor is plugged in';
    }
    return missing ? 'Needs a sensor on the board' : `✓ Uses: ${inputs.map(i => i.label).join(', ')}`;
};

/** A laptop whose camera sees a thumbs up. */
const LaptopPicture = ({K}) => (
    <svg width="132" height="88" viewBox="0 0 132 88" aria-hidden="true">
        <rect x="24" y="4" width="84" height="62" rx="7" fill={K.panel} stroke={K.ink} strokeWidth="2.5" />
        <circle cx="66" cy="11" r="2.6" fill={K.accent} />
        <rect x="32" y="18" width="68" height="41" rx="4" fill={K.gold} opacity="0.3" />
        <path
            d="M61 37l5-13c4 0 6 3 5 6l-1 5h8c3 0 4 2 4 4l-2 10c0 2-2 3-4 3H61zM52 37h6v15h-6z"
            fill={K.gold}
            stroke={K.ink}
            strokeWidth="2"
            strokeLinejoin="round"
        />
        <path d="M10 72h112l-6 9H16z" fill={K.panel} stroke={K.ink} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
);

const Heading = ({K, children}) => (
    <h3 style={{fontFamily: K.fontDisplay, fontSize: 20, fontWeight: 700, color: K.text, margin: '34px 0 12px'}}>{children}</h3>
);

/** The first question of Edge AI, and nothing else: moves, sensors or the camera, or a project that has it all. */
const KindPicker = ({kind, onPick}) => {
    const {K, connections} = useStudio();
    const inputs = sensorInputs(connections);
    return (
        <div>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16}}>
                {AI_KINDS.map(k => {
                    const missing = Boolean(kindProblem(k.id, connections));
                    return (
                        <button
                            key={k.id}
                            type="button"
                            className="tb-lift tb-paper"
                            aria-pressed={kind === k.id}
                            onClick={() => onPick(k.id)}
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                textAlign: 'left',
                                background: K.panel,
                                border: `2px solid ${kind === k.id ? K.accent : K.ink}`,
                                borderRadius: 18,
                                padding: 16,
                                boxShadow: K.shadow,
                                color: K.text,
                                cursor: 'pointer',
                                fontFamily: 'inherit'
                            }}
                        >
                            <span
                                style={{
                                    alignSelf: 'stretch',
                                    height: 104,
                                    borderRadius: 12,
                                    background: K.lilac,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 14,
                                    marginBottom: 14
                                }}
                            >
                                {k.id === 'camera' ?
                                    <LaptopPicture K={K} /> :
                                    picturesFor(k.id, inputs).map(id => <PartPicture key={id} id={id} width={96} height={72} />)}
                            </span>
                            <span style={{fontFamily: K.fontDisplay, fontSize: 20, fontWeight: 700}}>{k.label}</span>
                            <span style={{fontSize: 15, color: K.sub, lineHeight: 1.45, margin: '4px 0 12px'}}>{k.blurb}</span>
                            <span style={{fontSize: 14, fontWeight: 700, color: missing ? K.dim : K.green, marginTop: 'auto'}}>
                                {partsLine(k.id, missing, inputs)}
                            </span>
                        </button>
                    );
                })}
            </div>
            {kind ? null : (
                <React.Fragment>
                    <Heading K={K}>Or start with a project</Heading>
                    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16}}>
                        {AI_PROJECTS.map(t => <ProjectCard key={t.id} template={t} />)}
                    </div>
                </React.Fragment>
            )}
        </div>
    );
};

export default KindPicker;
