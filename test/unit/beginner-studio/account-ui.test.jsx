import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {logout} from '../../../src/lib/auth-client';
import TopBar from '../../../src/beginner-studio/components/layout/TopBar.jsx';
import MyProjectsDialog from '../../../src/beginner-studio/components/projects/MyProjectsDialog.jsx';
import {StudioProvider, useStudio} from '../../../src/beginner-studio/context/StudioContext.jsx';
import {UploadProvider} from '../../../src/beginner-studio/context/UploadContext.jsx';
import {listProjects} from '../../../src/beginner-studio/domain/autosave';

jest.mock('../../../src/lib/auth-client', () => ({logout: jest.fn()}));
jest.mock('../../../src/beginner-studio/domain/sound', () => ({playConnect: () => {}, playDisconnect: () => {}, playTick: () => {}}));

const EMAIL = 'ann@example.com';
const LED = {id: 'c1', moduleId: 'led', portId: 'D1', pin: '17', offsetX: 0, offsetY: 0};
const memoryStorage = () => {
    const data = {};
    return {
        getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
        setItem: (k, v) => {
            data[k] = String(v);
        },
        removeItem: k => {
            delete data[k];
        },
        key: i => Object.keys(data)[i],
        get length () {
            return Object.keys(data).length;
        }
    };
};

/** /api/projects in memory. */
let server;
const makeServer = () => {
    const projects = {};
    let n = 0;
    const s = {projects, gone: [], status: 0};
    s.put = (id, projectName, more) => {
        n++;
        projects[id] = {rev: `r${n}`, at: 1000 + n, project: Object.assign({v: 1, board: 'tinkerbit-s3', projectName, connections: [LED], program: [], cloud: null, activeTemplateId: null, ai: null}, more)};
    };
    s.fetch = jest.fn((address, {method, body} = {}) => {
        const answer = (status, said) => Promise.resolve({status, ok: status < 300, json: () => Promise.resolve(JSON.parse(JSON.stringify(said)))});
        if (String(address).indexOf('/api/projects') !== 0) {
            return answer(404, {});
        }
        if (s.status) {
            return answer(s.status, {code: s.status === 401 ? 'signed_out' : 'failed'});
        }
        const id = (/id=([^&]+)/.exec(address) || [])[1];
        if (!id) {
            return answer(200, {projects: Object.keys(projects).map(key => ({id: key, rev: projects[key].rev, at: projects[key].at})), gone: s.gone});
        }
        if (method === 'GET') {
            return answer(200, projects[id]);
        }
        if (method === 'DELETE') {
            delete projects[id];
            s.gone.push(id);
            return answer(200, {ok: true});
        }
        const {base, project} = JSON.parse(body);
        if ((projects[id] ? projects[id].rev : null) !== base) {
            return answer(409, {code: 'changed'});
        }
        s.put(id, project.projectName, project);
        return answer(200, {rev: projects[id].rev, at: projects[id].at});
    });
    return s;
};

let root;
let studio;
const Probe = () => {
    studio = useStudio();
    return null;
};
const realFetch = global.fetch;
const settle = async (ticks = 60) => {
    for (let i = 0; i < ticks; i++) {
        await Promise.resolve();
    }
};
const open = () => {
    root = document.createElement('div');
    document.body.appendChild(root);
    act(() => {
        ReactDOM.render(
            <StudioProvider user={{email: EMAIL, name: 'Ann'}}>
                <UploadProvider>
                    <Probe />
                    <TopBar />
                    <MyProjectsDialog />
                </UploadProvider>
            </StudioProvider>, root);
    });
};
const close = () => {
    if (root) {
        act(() => {
            ReactDOM.unmountComponentAtNode(root);
        });
        root.remove();
        root = null;
    }
};
const button = label => [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.textContent) === label);
const press = label => act(() => {
    button(label).dispatchEvent(new MouseEvent('click', {bubbles: true}));
});
const page = () => document.body.textContent;
const later = async ms => {
    act(() => {
        jest.runTimersToTime(ms);
    });
    await settle();
};
const build = name => {
    act(() => studio.newProject());
    act(() => studio.selectModule('led'));
    act(() => studio.connectToPort('D1'));
    act(() => studio.setProjectName(name));
};

beforeEach(() => {
    ['localStorage', 'sessionStorage'].forEach(name => {
        Object.defineProperty(window, name, {value: memoryStorage(), configurable: true, writable: true});
    });
    server = makeServer();
    global.fetch = server.fetch;
    logout.mockClear();
    jest.useFakeTimers();
});
afterEach(() => {
    close();
    jest.useRealTimers();
    global.fetch = realFetch;
});

test('a new computer: the last project is one click away', async () => {
    server.put('p1', 'Old lamp');
    server.put('p2', 'Night light');
    open();
    expect(button('Open Night light')).toBeUndefined();
    await settle();
    expect(studio.view).toBe('start');
    press('Open Night light');
    expect([studio.projectName, studio.view, studio.connections.length]).toEqual(['Night light', 'build', 1]);
    press('My projects');
    await settle();
    expect(page()).toContain('Old lamp');
    expect(page()).toContain('saved in your account');
    expect(page()).not.toContain('Only on this computer');
});

test('what is built goes to the account by itself, a moment after the last change', async () => {
    open();
    await settle();
    build('My lamp');
    await later(600);
    expect(Object.keys(server.projects).length).toBe(0);
    await later(4100);
    expect(Object.keys(server.projects).map(id => server.projects[id].project.projectName)).toEqual(['My lamp']);
    const calls = server.fetch.mock.calls.length;
    await later(60000);
    expect(server.fetch.mock.calls.length).toBe(calls);
});

test('the open project follows a change made on another computer', async () => {
    server.put('p1', 'Lamp');
    open();
    await settle();
    press('Open Lamp');
    await later(600);
    await later(4100);
    server.put('p1', 'Lamp, better');
    act(() => {
        studio.syncAccount();
    });
    await settle();
    expect(studio.projectName).toBe('Lamp, better');
    // It is no change of ours.
    await later(600);
    await later(5000);
    expect(server.projects.p1.project.projectName).toBe('Lamp, better');
    expect(listProjects(EMAIL).length).toBe(1);
});

test('without a connection it says so, marks the project, and tries again', async () => {
    server.status = 500;
    open();
    await settle();
    build('My lamp');
    await later(600);
    press('My projects');
    await settle();
    expect(page()).toContain('can’t be reached right now');
    expect(page()).toContain('Only on this computer');
    server.status = 0;
    await later(31000);
    expect(page()).toContain('saved in your account');
    expect(page()).not.toContain('Only on this computer');
});

test('signed out in between: a way to sign in again', async () => {
    server.status = 401;
    open();
    await settle();
    press('My projects');
    await settle();
    expect(document.querySelector('a[href="/login?next=%2Fbeginner"]').textContent).toBe('Sign in again');
});

test('deleting takes it out of the account as well', async () => {
    server.put('p1', 'Lamp');
    open();
    await settle();
    press('My projects');
    await settle();
    press('Delete Lamp');
    press('Delete');
    await later(4100);
    expect(server.projects).toEqual({});
});

describe('signing out', () => {
    const openSignOut = () => {
        act(() => {
            document.querySelector('button[aria-haspopup="menu"]').dispatchEvent(new MouseEvent('click', {bubbles: true}));
        });
        press('Sign out');
    };
    const tickShared = () => act(() => {
        document.querySelector('[role="dialog"] input[type="checkbox"]').dispatchEvent(new MouseEvent('click', {bubbles: true}));
    });

    test('sends the last change first', async () => {
        open();
        await settle();
        build('My lamp');
        openSignOut();
        expect(page()).toContain('saved in your account, and they stay on this computer too');
        press('Sign out');
        expect(logout).not.toHaveBeenCalled();
        await settle();
        expect(logout).toHaveBeenCalledTimes(1);
        expect(Object.keys(server.projects).length).toBe(1);
    });

    test('a shared computer: removed here, kept in the account', async () => {
        open();
        await settle();
        build('My lamp');
        openSignOut();
        tickShared();
        press('Sign out');
        await settle();
        expect(logout).toHaveBeenCalledTimes(1);
        expect(listProjects(EMAIL)).toEqual([]);
        // Nothing comes back into this browser.
        await later(60000);
        expect(listProjects(EMAIL)).toEqual([]);
        expect(Object.keys(server.projects).length).toBe(1);
    });

    test('a shared computer without a connection: it names what would be lost, and asks again', async () => {
        open();
        await settle();
        build('My lamp');
        server.status = 500;
        openSignOut();
        tickShared();
        press('Sign out');
        await settle();
        expect(logout).not.toHaveBeenCalled();
        expect(document.querySelector('[role="dialog"] [role="alert"]').textContent).toContain('Not in your account yet: “My lamp”.');
        expect(listProjects(EMAIL).length).toBe(1);
        press('Sign out anyway');
        expect(logout).toHaveBeenCalledTimes(1);
        expect(listProjects(EMAIL)).toEqual([]);
    });

    test('a server that never answers holds nobody back', async () => {
        open();
        await settle();
        build('My lamp');
        global.fetch = () => new Promise(() => {});
        openSignOut();
        press('Sign out');
        await settle();
        expect(logout).not.toHaveBeenCalled();
        await later(8100);
        expect(logout).toHaveBeenCalledTimes(1);
    });
});
