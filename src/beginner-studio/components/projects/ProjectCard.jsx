import React from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {partsFor} from '../../domain/box';
import {moduleById} from '../../domain/modules';
import PartPicture from '../shared/PartPicture.jsx';

const Tag = ({K, tone, children}) => {
    const [background, color] = {
        green: [K.greenSoft, K.greenText],
        orange: [K.orangeSoft, K.text],
        red: [K.redSoft, K.text],
        lilac: [K.lilac, K.text]
    }[tone];
    return (
        <span style={{fontSize: 13, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background, color}}>{children}</span>
    );
};

const LEVELS = {Beginner: ['green', 'Easy'], Medium: ['orange', 'Medium'], Advanced: ['red', 'Hard']};

/** A ready-made project: its parts as they look on the table, what it does and, in the library, what it needs. */
const ProjectCard = ({template, needs = false}) => {
    const {K, loadTemplate, activeTemplateId} = useStudio();
    const parts = partsFor(template);
    const [tone, level] = LEVELS[template.difficulty] || LEVELS.Beginner;
    return (
        <button
            type="button"
            className="tb-lift tb-paper"
            onClick={() => loadTemplate(template.id)}
            style={{
                display: 'flex',
                flexDirection: 'column',
                textAlign: 'left',
                background: K.panel,
                border: `2px solid ${K.ink}`,
                borderRadius: 18,
                padding: 14,
                boxShadow: K.shadow,
                cursor: 'pointer',
                color: K.text
            }}
        >
            <span
                style={{
                    height: 78,
                    alignSelf: 'stretch',
                    borderRadius: 12,
                    background: K.lilac,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    marginBottom: 12,
                    overflow: 'hidden'
                }}
            >
                {(parts.length ? parts : template.connections.map(c => c.moduleId)).slice(0, 3).map(id => (
                    <PartPicture key={id} id={id} width={parts.length > 2 ? 62 : 82} height={58} />
                ))}
            </span>
            <span style={{fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700, lineHeight: 1.25}}>{template.name}</span>
            <span style={{fontSize: 15, color: K.sub, lineHeight: 1.4, margin: '4px 0 0'}}>{template.description}</span>
            {needs ? (
                <React.Fragment>
                    <span style={{fontSize: 13, color: K.dim, lineHeight: 1.4, margin: '6px 0 10px'}}>
                        {parts.length ?
                            `You need: ${parts.map(id => moduleById(id).name).join(', ')}` :
                            'You need only the board'}
                    </span>
                    <span style={{display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 'auto'}}>
                        <Tag K={K} tone={tone}>{level}</Tag>
                        {template.cloud ? <Tag K={K} tone="lilac">{'Cloud'}</Tag> : null}
                        {template.ai ? <Tag K={K} tone="lilac">{'AI'}</Tag> : null}
                        {activeTemplateId === template.id ? <Tag K={K} tone="lilac">{'Open now'}</Tag> : null}
                    </span>
                </React.Fragment>
            ) : null}
        </button>
    );
};

export default ProjectCard;
