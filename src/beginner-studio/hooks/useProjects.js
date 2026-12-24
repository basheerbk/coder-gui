import {useCallback, useMemo, useRef} from 'react';

import {spreadConnections} from '../components/build/ModuleArt.jsx';
import {cleanAi} from '../domain/ai/aiState';
import {
    deleteProject as removeProject,
    isEmptyProject,
    listProjects,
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
    wish: null,
    chat: [],
    chatOpen: false,
    selectedModule: null,
    addTarget: null,
    wireHint: null,
    flashPortId: null,
    showProjectLibrary: false,
    showMyProjects: false,
    showCloudSetup: false,
    view: 'build'
});

/** "Button Lamp", or "Button Lamp 2" when the account has one of that name. */
const freeName = (email, name) => {
    const taken = listProjects(email).map(p => p.name.toLowerCase());
    let free = name;
    for (let n = 2; taken.indexOf(free.toLowerCase()) !== -1; n++) {
        free = `${name} ${n}`;
    }
    return free;
};

const plugs = connections => connections.map(c => [c.id, c.moduleId, c.portId]);
const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Is it a ready-made project just as it comes? Then there is nothing of the student's in it. */
const isUntouched = state => {
    const tpl = state.activeTemplateId && !state.cloud ? templateById(state.activeTemplateId) : null;
    return Boolean(tpl) && state.projectName.replace(/ \d+$/, '') === tpl.name.replace(/ \d+$/, '') &&
        alike(plugs(state.connections), plugs(tpl.connections)) && alike(state.program, tpl.program) &&
        alike(state.ai, cleanAi(tpl.ai));
};

const NOT_SAVED = name => `This browser has no room to save “${name}”. Open the other project anyway? “${name}” will be gone.\n\n` +
    'To keep it, press Cancel, then use My projects, Save to a file.';

/**
 * Opens, starts and deletes projects. The one that is open is always saved first, so none is lost.
 * @param {object} state studio state
 * @param {Function} setState studio setState
 * @param {string} email signed-in account
 * @param {Function} saveNow from useAutosave
 * @returns {object} loadTemplate, newProject, openBuilt, changeBuilt, openSaved, openFile, deleteSaved, fileOf
 */
const useProjects = (state, setState, email, saveNow) => {
    const latest = useRef(state);
    latest.current = state;

    /** Saves the open project. False when the student decided to stay with it. */
    const leave = useCallback(() => {
        const now = latest.current;
        if (isUntouched(now)) {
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
        show({
            projectId: newProjectId(),
            connections: spreadConnections(tpl.connections),
            program: JSON.parse(JSON.stringify(tpl.program)),
            ai: cleanAi(tpl.ai),
            projectName: freeName(email, tpl.name),
            activeTemplateId: tpl.id
        });
    }, [email, leave, show]);

    /**
     * Opens a project that was made from a wish (domain/wish).
     * @param {object} project {connections, program, name}
     * @param {object} told what to tell the student about it: {wish} or {chat, chatOpen}
     * @returns {boolean} false when the student stayed with the open project
     */
    const openBuilt = useCallback(({connections, program, name}, told) => {
        if (!leave()) {
            return false;
        }
        playConnect();
        show(Object.assign({connections: spreadConnections(connections), program, projectName: freeName(email, name)}, told));
        return true;
    }, [email, leave, show]);

    /** Adds a line to the chat about a project, if that one is still open. */
    const addChat = useCallback((projectId, line) => {
        setState(prev => (prev.projectId === projectId ? Object.assign({}, prev, {chat: prev.chat.concat([line])}) : prev));
    }, [setState]);

    /**
     * Changes the open project as wished: one step for Undo.
     * @param {object} basis {projectId, connections, program} the wish was about
     * @param {object} project {connections, program} what came of it
     * @param {object} done line for the chat
     * @param {object} tooLate line for the chat when the student changed the project meanwhile: theirs stays
     */
    const changeBuilt = useCallback((basis, {connections, program}, done, tooLate) => {
        setState(prev => {
            if (prev.projectId !== basis.projectId) {
                return prev;
            }
            if (prev.connections !== basis.connections || prev.program !== basis.program) {
                return Object.assign({}, prev, {chat: prev.chat.concat([tooLate])});
            }
            return Object.assign({}, prev, {
                connections: spreadConnections(connections),
                program,
                activeTemplateId: null,
                selectedModule: null,
                addTarget: null,
                chat: prev.chat.concat([done])
            });
        });
    }, [setState]);

    const setChatOpen = useCallback(chatOpen => setState(prev => Object.assign({}, prev, {chatOpen},
        chatOpen ? {showCodePanel: false, showSerial: false} : null)), [setState]);

    const setHelper = useCallback(helper => setState(prev => Object.assign({}, prev, {helper})), [setState]);

    const closeWish = useCallback(() => setState(prev => Object.assign({}, prev, {wish: null})), [setState]);

    const newProject = useCallback(() => {
        if (leave()) {
            show({projectName: freeName(email, 'My Project')});
        }
    }, [email, leave, show]);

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
            show(Object.assign(project, {projectName: freeName(email, project.projectName)}));
        }
        return '';
    }, [email, leave, show]);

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
        () => ({loadTemplate, newProject, openBuilt, changeBuilt, addChat, setChatOpen, setHelper, closeWish, openSaved, openFile, deleteSaved, fileOf}),
        [loadTemplate, newProject, openBuilt, changeBuilt, addChat, setChatOpen, setHelper, closeWish, openSaved, openFile, deleteSaved, fileOf]
    );
};

export default useProjects;
