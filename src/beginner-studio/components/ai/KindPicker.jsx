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
    if (kind === 'motion') {
        return missing ? 'Studio adds the motion sensor for you' : '✓ The motion sensor is plugged in';
    }
    return missing ? 'Needs a sensor on the board' : `✓ Uses: ${inputs.map(i => i.label).join(', ')}`;
};

const Heading = ({K, children}) => (
    <h3 style={{fontFamily: K.fontDisplay, fontSize: 20, fontWeight: 700, color: K.text, margin: '34px 0 12px'}}>{children}</h3>
);

/** The first question of Edge AI, and nothing else: moves or sensors, or a project that has it all. */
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
                                {picturesFor(k.id, inputs).map(id => <PartPicture key={id} id={id} width={96} height={72} />)}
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
