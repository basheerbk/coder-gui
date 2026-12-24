import {useCallback, useMemo, useRef} from 'react';

import {spreadConnections} from '../components/build/ModuleArt.jsx';
import {cleanAi} from '../domain/ai/aiState';
import {
    deleteProject as removeProject,
    isEmptyProject,
    newProjectId,
    openProject as readProject,
    projectFile,
    readProjectFile
} from '../domain/autosave';
import {playConnect} from '../domain/sound';
import {templateById} from '../domain/templates';

/** What every project starts with; the rest of the studio state (theme, panels) stays as it is. */
const blank = () => ({
    projectId: newProjectId(),
    projectName: 'My Project',
    connections: [],
    program: [],
    cloud: null,
    activeTemplateId: null,
    ai: null,
    moved: null,
    selectedModule: null,
    addTarget: null,
    wireHint: null,
    flashPortId: null,
    showProjectLibrary: false,
    showMyProjects: false,
    showCloudSetup: false,
    view: 'build'
});

const NOT_SAVED = name => `This browser has no room to save “${name}”. Open the other project anyway? “${name}” will be gone.\n\n` +
    'To keep it, press Cancel, then use My projects, Save to a file.';

/**
 * Opens, starts and deletes projects. The one that is open is always saved first, so none is lost.
 * @param {object} state studio state
 * @param {Function} setState studio setState
 * @param {string} email signed-in account
 * @param {Function} saveNow from useAutosave
 * @returns {object} loadTemplate, newProject, openSaved, openFile, deleteSaved, fileOf
 */
const useProjects = (state, setState, email, saveNow) => {
    const latest = useRef(state);
    latest.current = state;
    // A ready-made project as it was opened: until something changes, there is nothing of the student's in it.
    const pristine = useRef(null);

    /** Saves the open project. False when the student decided to stay with it. */
    const leave = useCallback(() => {
        const now = latest.current;
        const p = pristine.current;
        if (p && p.projectId === now.projectId && p.connections === now.connections && p.program === now.program &&
            p.ai === now.ai && p.projectName === now.projectName && !now.cloud) {
            removeProject(email, now.projectId);
            return true;
        }
        return isEmptyProject(now) || saveNow() || window.confirm(NOT_SAVED(now.projectName));
    }, [email, saveNow]);

    const show = useCallback(project => {
        setState(prev => Object.assign({}, prev, blank(), project));
    }, [setState]);

    const loadTemplate = useCallback(templateId => {
        const tpl = templateById(templateId);
        if (!tpl || !leave()) {
            return;
        }
        playConnect();
        const project = {
            projectId: newProjectId(),
            connections: spreadConnections(tpl.connections),
            program: JSON.parse(JSON.stringify(tpl.program)),
            ai: cleanAi(tpl.ai),
            projectName: tpl.name,
            activeTemplateId: tpl.id
        };
        pristine.current = project;
        show(project);
    }, [leave, show]);

    const newProject = useCallback(() => {
        if (leave()) {
            show({});
        }
    }, [leave, show]);

    const openSaved = useCallback(id => {
        if (id === latest.current.projectId) {
            setState(prev => Object.assign({}, prev, {showMyProjects: false, view: prev.view === 'start' ? 'build' : prev.view}));
            return true;
        }
        if (!leave()) {
            return true;
        }
        const project = readProject(email, id);
        if (!project) {
            return false;
        }
        show(project.moved ? Object.assign(project, {connections: spreadConnections(project.connections)}) : project);
        return true;
    }, [email, leave, setState, show]);

    /** @returns {string} why the file cannot be opened, or '' */
    const openFile = useCallback(text => {
        const {project, problem} = readProjectFile(text);
        if (problem) {
            return problem;
        }
        if (leave()) {
            show(project);
        }
        return '';
    }, [leave, show]);

    /** Deletes a project for good. The open one makes room for an empty one. */
    const deleteSaved = useCallback(id => {
        removeProject(email, id);
        if (id === latest.current.projectId) {
            setState(prev => Object.assign({}, prev, blank(), {view: 'start', showMyProjects: true}));
        }
    }, [email, setState]);

    const fileOf = useCallback(id => {
        const project = id === latest.current.projectId ? latest.current : readProject(email, id);
        return project ? projectFile(project) : null;
    }, [email]);

    return useMemo(
        () => ({loadTemplate, newProject, openSaved, openFile, deleteSaved, fileOf}),
        [loadTemplate, newProject, openSaved, openFile, deleteSaved, fileOf]
    );
};

export default useProjects;
