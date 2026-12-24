import React, {useEffect, useRef, useState} from 'react';

import {useStudio} from '../../context/StudioContext.jsx';
import {listProjects} from '../../domain/autosave';
import {canLeave} from '../../../iot/router';
import Modal from '../shared/Modal.jsx';
import PartPicture from '../shared/PartPicture.jsx';
import buttonStyle from '../shared/buttonStyle';

const whenUsed = (at, now = new Date()) => {
    if (!at) {
        return '';
    }
    const d = new Date(at);
    const time = d.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
    const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400000);
    if (days <= 0) {
        return `Today, ${time}`;
    }
    return days === 1 ? `Yesterday, ${time}` : d.toLocaleDateString([], {day: 'numeric', month: 'long', year: 'numeric'});
};

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const saveFile = ({name, text}) => {
    const url = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const Row = ({K, project, open, asking, onOpen, onFile, onAsk, onKeep, onDelete}) => (
    <li
        style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            padding: '10px 12px',
            marginBottom: 10,
            borderRadius: 16,
            border: `${open ? 2 : 1.5}px solid ${open ? K.ink : K.border}`,
            background: open ? K.lilac : K.panel
        }}
    >
        <span aria-hidden="true" style={{display: 'flex', width: 128, justifyContent: 'center', gap: 4, overflow: 'hidden'}}>
            {project.parts.slice(0, 2).map(id => <PartPicture key={id} id={id} width={62} height={46} />)}
        </span>
        <span style={{flex: '1 1 180px', minWidth: 0}}>
            <span style={{display: 'block', fontFamily: K.fontDisplay, fontSize: 18, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis'}}>
                {project.name}
            </span>
            <span style={{display: 'block', fontSize: 14, color: K.dim}}>
                {[open ? 'Open now' : whenUsed(project.savedAt), count(project.parts.length, 'part', 'parts'), count(project.blocks, 'block', 'blocks')]
                    .filter(Boolean).join(' · ')}
            </span>
        </span>
        {asking ? (
            <span role="alert" style={{display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8}}>
                <b style={{fontSize: 15}}>{'Delete it for good?'}</b>
                <button type="button" onClick={onDelete} style={buttonStyle(K, 'danger', false, true)}>{'Delete'}</button>
                <button type="button" onClick={onKeep} style={buttonStyle(K, 'secondary', false, true)}>{'Keep it'}</button>
            </span>
        ) : (
            <span style={{display: 'flex', gap: 8}}>
                <button type="button" aria-label={`Open ${project.name}`} onClick={onOpen} style={buttonStyle(K, 'secondary', false, true)}>{'Open'}</button>
                <button type="button" aria-label={`Save ${project.name} to a file`} onClick={onFile} style={buttonStyle(K, 'quiet', false, true)}>{'Save to a file'}</button>
                <button type="button" aria-label={`Delete ${project.name}`} onClick={onAsk} style={buttonStyle(K, 'quiet', false, true)}>{'Delete'}</button>
            </span>
        )}
    </li>
);

const Projects = () => {
    const {
        K, user, projectId, projectName, view, setView, setShowMyProjects, saveNow, openSaved, openFile, deleteSaved, fileOf
    } = useStudio();
    const email = user && user.email;
    const fileInput = useRef(null);
    const [list, setList] = useState(null);
    const [asking, setAsking] = useState(null);
    const [problem, setProblem] = useState('');
    const [unsaved, setUnsaved] = useState(false);

    useEffect(() => {
        const saved = saveNow();
        setList(listProjects(email));
        setUnsaved(!saved);
    }, [projectId]);

    const close = () => setShowMyProjects(false);
    // The Cloud page may hold an unsaved change.
    const leaving = then => {
        if (view !== 'cloud' || canLeave()) {
            then();
        }
    };
    const pickFile = e => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => setProblem(openFile(String(reader.result)));
        reader.onerror = () => setProblem('This file could not be read. Try again.');
        reader.readAsText(file);
    };
    const save = id => {
        const file = fileOf(id);
        if (file) {
            saveFile(file);
        }
    };

    return (
        <Modal title="My projects" onClose={close} width={820}>
            <div style={{display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16}}>
                <button
                    type="button"
                    onClick={() => leaving(() => {
                        close();
                        setView('start');
                    })}
                    style={buttonStyle(K, 'gold')}
                >
                    {'+ New project'}
                </button>
                <button type="button" onClick={() => leaving(() => fileInput.current.click())} style={buttonStyle(K, 'secondary')}>
                    {'Open a file'}
                </button>
                <input
                    ref={fileInput}
                    type="file"
                    accept=".tinkerbit,.json"
                    aria-label="Project file"
                    onChange={pickFile}
                    style={{display: 'none'}}
                />
            </div>
            {unsaved ? (
                <div role="alert" style={{margin: '0 0 14px', padding: '12px 14px', borderRadius: 12, border: `1.5px solid ${K.red}`, background: K.redSoft, fontSize: 15, lineHeight: 1.5}}>
                    <b>{`“${projectName}” is not saved.`}</b>
                    {' This browser has no room for it. Save it to a file now.'}
                    <div style={{marginTop: 10}}>
                        <button type="button" onClick={() => save(projectId)} style={buttonStyle(K, 'primary', false, true)}>
                            {'Save it to a file'}
                        </button>
                    </div>
                </div>
            ) : null}
            {problem ? (
                <p role="alert" style={{margin: '0 0 14px', padding: '10px 14px', borderRadius: 12, border: `1.5px solid ${K.red}`, background: K.redSoft, fontSize: 15}}>
                    {problem}
                </p>
            ) : null}
            {list && list.length ? (
                <ul style={{listStyle: 'none', margin: 0, padding: 0}}>
                    {list.map(project => (
                        <Row
                            key={project.id}
                            K={K}
                            project={project}
                            open={project.id === projectId}
                            asking={asking === project.id}
                            onOpen={() => leaving(() => {
                                if (!openSaved(project.id)) {
                                    setProblem(`“${project.name}” could not be opened.`);
                                }
                            })}
                            onFile={() => save(project.id)}
                            onAsk={() => setAsking(project.id)}
                            onKeep={() => setAsking(null)}
                            onDelete={() => {
                                deleteSaved(project.id);
                                setAsking(null);
                                setProblem('');
                                // There may be room now.
                                setUnsaved(!saveNow());
                                setList(listProjects(email));
                            }}
                        />
                    ))}
                </ul>
            ) : (
                <p style={{margin: '4px 0 12px', fontSize: 15, color: K.sub}}>
                    {'No projects yet. Everything you build is kept here by itself.'}
                </p>
            )}
            <p style={{margin: '6px 0 0', fontSize: 14, color: K.dim, lineHeight: 1.5}}>
                {'Your projects are kept in this browser, on this computer. To take one to another computer, save it to a file.'}
            </p>
        </Modal>
    );
};

const MyProjectsDialog = () => (useStudio().showMyProjects ? <Projects /> : null);

export {whenUsed};
export default MyProjectsDialog;
