import React, {createContext, useContext, useMemo, useState} from 'react';

import useAccountProjects from '../hooks/useAccountProjects';
import useAiActions from '../hooks/useAiActions';
import useAutosave from '../hooks/useAutosave';
import useProjects from '../hooks/useProjects';
import useStudioActions from '../hooks/useStudioActions';
import useUndoHistory from '../hooks/useUndoHistory';
import {spreadConnections} from '../components/build/ModuleArt.jsx';
import {isEmptyProject, loadProject, newProjectId} from '../domain/autosave';
import {generatePython} from '../domain/pycodegen';
import {readStoredTheme, tokensFor} from '../domain/tokens';

const StudioContext = createContext(null);

const freshState = () => ({
    // Its place in the browser (domain/autosave.js).
    projectId: newProjectId(),
    connections: [],
    program: [],
    selectedModule: null,
    addTarget: null,
    projectName: 'My Project',
    activeTemplateId: null,
    categoryFilter: 'all',
    showCodePanel: false,
    showSerial: false,
    showProjectLibrary: false,
    showMyProjects: false,
    // The browser refused to save the project (full, or private mode).
    notSaved: false,
    // start | build | code | run | cloud | ai
    view: 'start',
    flashPortId: null,
    wireHint: null,
    // {deviceId, deviceName, intervalSec, ssid, email} once Cloud is set up; never holds secrets.
    cloud: null,
    showCloudSetup: false,
    // {kind, things: [{id, name}], samples: [{thing, take, f}], sig} once Edge AI is used.
    ai: null,
    // {say, lines} after Studio built the open project by the words of a wish, until the student closes it.
    wish: null,
    // The chat with the AI about the open project (components/wish/useWish.js). It is not saved.
    chat: [],
    chatOpen: false,
    // The AI helper: null until it is known, false without one, or {adult}
    helper: null,
    // Edge AI is recording: undo waits until the examples are saved.
    aiBusy: false,
    // {removed: part names} after a project of the older board was opened, until the student has seen it.
    moved: null,
    theme: typeof window === 'undefined' ? 'light' : readStoredTheme()
});

/** Start from the account's autosaved project when there is one. */
const initialState = email => {
    const saved = typeof window === 'undefined' ? null : loadProject(email);
    if (saved && saved.moved) {
        saved.connections = spreadConnections(saved.connections);
    }
    return Object.assign(freshState(), saved, saved && !isEmptyProject(saved) ? {view: 'build'} : null);
};

/**
 * @param {object} props.user signed-in account from /api/auth/me ({email, name, picture}), or null in local dev
 */
const StudioProvider = ({user, children}) => {
    const email = user && user.email ? user.email : null;
    const [state, setState] = useState(() => initialState(email));
    const actions = useStudioActions(state, setState);
    const autosave = useAutosave(state, setState, email);
    const projects = useProjects(state, setState, email, autosave.saveNow);
    const inAccount = useAccountProjects(state, setState, email, autosave.saveNow);
    const aiActions = useAiActions(setState);
    const history = useUndoHistory(state, setState);
    const {connections, program, ai} = state;
    // main.py. The WiFi password and device key are never in it: Upload sends them in a file of their own.
    const generatedCode = useMemo(() => generatePython(connections, program, {ai}), [connections, program, ai]);
    const K = tokensFor(state.theme);

    const value = useMemo(() => Object.assign({}, state, actions, projects, inAccount, aiActions, history, autosave, {
        generatedCode,
        K,
        user
    }), [
        state,
        actions,
        projects,
        inAccount,
        aiActions,
        history,
        autosave,
        user,
        generatedCode,
        K
    ]);

    return (
        <StudioContext.Provider value={value}>
            {children}
        </StudioContext.Provider>
    );
};

const useStudio = () => {
    const ctx = useContext(StudioContext);
    if (!ctx) {
        throw new Error('useStudio must be used within StudioProvider');
    }
    return ctx;
};

export {StudioProvider, useStudio};
