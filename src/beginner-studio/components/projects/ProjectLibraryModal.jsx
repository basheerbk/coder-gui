import React, {useEffect, useMemo, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {readBox} from '../../domain/autosave';
import {makeable} from '../../domain/box';
import {TEMPLATES} from '../../domain/templates';
import Modal from '../shared/Modal.jsx';

import ProjectCard from './ProjectCard.jsx';

const FILTERS = [
    {id: 'all', label: 'All'},
    {id: 'box', label: 'With my parts'},
    {id: 'Beginner', label: 'Easy'},
    {id: 'Medium', label: 'Medium'},
    {id: 'Advanced', label: 'Hard'},
    {id: 'cloud', label: 'Cloud'},
    {id: 'ai', label: 'AI'}
];

const RANK = {Beginner: 0, Medium: 1, Advanced: 2};

const listFor = (filter, mine) => {
    if (filter === 'box') {
        return mine;
    }
    return TEMPLATES.filter(tpl => {
        if (filter === 'all') {
            return true;
        }
        if (filter === 'cloud' || filter === 'ai') {
            return Boolean(tpl[filter]);
        }
        return tpl.difficulty === filter;
    }).sort((a, b) => ((RANK[a.difficulty] || 0) - (RANK[b.difficulty] || 0)) || a.name.localeCompare(b.name));
};

/** Every ready-made project. showProjectLibrary is 'box' when it opens on what the student's parts can make. */
const ProjectLibraryModal = () => {
    const {showProjectLibrary, setShowProjectLibrary, user, K} = useStudio();
    const [filter, setFilter] = useState('all');
    const open = Boolean(showProjectLibrary);
    const mine = useMemo(() => (open ? makeable(readBox(user && user.email)) : []), [open, user]);
    const shown = useMemo(() => listFor(filter, mine), [filter, mine]);

    useEffect(() => {
        if (open) {
            setFilter(showProjectLibrary === 'box' ? 'box' : 'all');
        }
    }, [open, showProjectLibrary]);

    if (!open) {
        return null;
    }

    return (
        <Modal title="Ready-made projects" onClose={() => setShowProjectLibrary(false)} width={1080}>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18}}>
                {FILTERS.filter(f => f.id !== 'box' || mine.length).map(f => {
                    const active = filter === f.id;
                    return (
                        <button
                            key={f.id}
                            type="button"
                            className={active ? undefined : 'tb-paper'}
                            aria-pressed={active}
                            onClick={() => setFilter(f.id)}
                            style={{
                                border: `1.5px solid ${active ? K.accent : K.border}`,
                                background: active ? K.accent : K.panel,
                                color: active ? K.onAccent : K.sub,
                                borderRadius: 999,
                                minHeight: 38,
                                padding: '0 16px',
                                fontSize: 15,
                                fontWeight: 700,
                                cursor: 'pointer'
                            }}
                        >
                            {`${f.label} · ${listFor(f.id, mine).length}`}
                        </button>
                    );
                })}
            </div>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 18, padding: '0 4px 6px 0'}}>
                {shown.map(tpl => <ProjectCard key={tpl.id} template={tpl} needs />)}
            </div>
        </Modal>
    );
};

export default ProjectLibraryModal;
