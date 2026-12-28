import createApi from '../../../src/beginner-studio/domain/account/api';
import {forAccount, fromAccount, hashOf} from '../../../src/beginner-studio/domain/account/content';
import {linkOf} from '../../../src/beginner-studio/domain/account/links';
import {isWaiting, syncProjects, waitingIds} from '../../../src/beginner-studio/domain/account/sync';
import {
    deleteProject, forgetProject, listProjects, openProject, saveProject, storedProject
} from '../../../src/beginner-studio/domain/autosave';
import {templateById} from '../../../src/beginner-studio/domain/templates';

const EMAIL = 'ann@example.com';
const LED = {id: 'c1', moduleId: 'led', portId: 'D1', pin: '17'};
const BLINK = {uid: 'b1', type: 'blink', params: {}, children: [], elseChildren: []};

/** A browser of its own for each computer. */
const computer = () => {
    const data = {};
    const mine = {
        data,
        full: false,
        refused: {},
        getItem: k => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
        setItem: (k, v) => {
            if (mine.full) {
                throw new Error('QuotaExceededError');
            }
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
    return mine;
};
const sitAt = pc => Object.defineProperty(window, 'localStorage', {value: pc, configurable: true, writable: true});

/** The server's rules, without the server (its own tests: services/site/test/projects.test.mjs). */
const makeAccount = () => {
    const projects = {};
    const gone = {};
    let n = 0;
    const account = {projects, gone, calls: [], lose: false, down: false, limit: Infinity};
    const call = (name, id, work) => {
        account.calls.push(`${name} ${id || ''}`.trim());
        if (account.down) {
            return Promise.reject(Object.assign(new Error('offline'), {code: 'offline'}));
        }
        const said = JSON.parse(JSON.stringify(work()));
        if (account.lose && name !== 'list') {
            account.lose = false;
            return Promise.reject(Object.assign(new Error('offline'), {code: 'offline'}));
        }
        return Promise.resolve(said);
    };
    account.api = {
        list: () => call('list', '', () => ({
            projects: Object.keys(projects).map(id => ({id, rev: projects[id].rev, at: projects[id].at})), gone: Object.keys(gone)
        })),
        read: id => call('read', id, () => projects[id] || null),
        save: (id, base, project) => call('save', id, () => {
            const old = projects[id];
            if ((old ? old.rev : null) !== base) {
                return {code: 'changed'};
            }
            if (JSON.stringify(project).length > account.limit) {
                return {code: 'too_big'};
            }
            n++;
            projects[id] = {rev: `r${n}`, at: 5000 + n, project: JSON.parse(JSON.stringify(project))};
            delete gone[id];
            return {rev: projects[id].rev, at: projects[id].at};
        }),
        remove: (id, base) => call('remove', id, () => {
            if (projects[id] && projects[id].rev !== base) {
                return {code: 'changed'};
            }
            delete projects[id];
            gone[id] = 1;
            return {ok: true};
        })
    };
    return account;
};

let laptop;
let school;
let account;
let clock;
const realNow = Date.now;
beforeEach(() => {
    laptop = computer();
    school = computer();
    account = makeAccount();
    clock = 1000;
    Date.now = () => ++clock;
    sitAt(laptop);
});
afterEach(() => {
    Date.now = realNow;
});

const sync = (pc, more) => {
    sitAt(pc);
    return syncProjects(Object.assign({email: EMAIL, api: account.api, refused: pc.refused, saveOpen: () => {}}, more));
};
const make = (id, projectName, more) => saveProject(EMAIL, Object.assign(
    {projectId: id, projectName, connections: [LED], program: [BLINK], cloud: null, activeTemplateId: null, ai: null}, more));
const names = pc => {
    sitAt(pc);
    return listProjects(EMAIL).map(p => p.name).sort();
};

describe('projects in the account', () => {
    test('a project made on the laptop is there at school, and changes go both ways', async () => {
        make('p1', 'Lamp');
        expect(isWaiting(EMAIL, 'p1')).toBe(true);
        await sync(laptop);
        expect(isWaiting(EMAIL, 'p1')).toBe(false);

        const out = await sync(school);
        expect(out.replaced).toEqual(['p1']);
        expect(names(school)).toEqual(['Lamp']);
        expect(openProject(EMAIL, 'p1').connections).toEqual([LED]);

        make('p1', 'Lamp 2');
        await sync(school);
        await sync(laptop);
        expect(names(laptop)).toEqual(['Lamp 2']);
    });

    test('when nothing changed, one question is all it takes', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        // The page saves again, with another time and the same project.
        make('p1', 'Lamp');
        account.calls.length = 0;
        await sync(laptop);
        expect(account.calls).toEqual(['list']);
    });

    test('changed on both computers: both versions stay, on both', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        await sync(school);
        make('p1', 'School lamp');
        await sync(school);
        sitAt(laptop);
        make('p1', 'Home lamp');
        await sync(laptop);
        await sync(school);
        const both = ['Home lamp', 'School lamp (other computer)'];
        expect(names(laptop)).toEqual(both);
        expect(names(school)).toEqual(both);
        await sync(laptop);
        await sync(school);
        expect(Object.keys(account.projects).length).toBe(2);
    });

    test('deleted on one computer: it goes away on the other, unless that one changed it', async () => {
        make('p1', 'Old');
        make('p2', 'Busy');
        await sync(laptop);
        await sync(school);
        sitAt(laptop);
        deleteProject(EMAIL, 'p1');
        deleteProject(EMAIL, 'p2');
        expect(waitingIds(EMAIL).sort()).toEqual(['p1', 'p2']);
        await sync(laptop);
        expect([Object.keys(account.projects), waitingIds(EMAIL)]).toEqual([[], []]);

        sitAt(school);
        make('p2', 'Busy, better');
        const out = await sync(school);
        expect(out.removed).toEqual(['p1']);
        expect(names(school)).toEqual(['Busy, better']);
        await sync(laptop);
        expect(names(laptop)).toEqual(['Busy, better']);
    });

    test('deleted here while another computer changed it: it comes back', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        await sync(school);
        make('p1', 'Lamp, better');
        await sync(school);
        sitAt(laptop);
        deleteProject(EMAIL, 'p1');
        await sync(laptop);
        expect(names(laptop)).toEqual(['Lamp, better']);
    });

    test('an account that lost its projects gets them back; it never empties a computer', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        delete account.projects.p1;
        await sync(laptop);
        expect(names(laptop)).toEqual(['Lamp']);
        expect(account.projects.p1.project.projectName).toBe('Lamp');
    });

    test('without a connection everything stays here and goes later', async () => {
        make('p1', 'Lamp');
        account.down = true;
        let code = '';
        await sync(laptop).catch(err => {
            ({code} = err);
        });
        expect([code, isWaiting(EMAIL, 'p1'), names(laptop)]).toEqual(['offline', true, ['Lamp']]);
        account.down = false;
        await sync(laptop);
        expect(isWaiting(EMAIL, 'p1')).toBe(false);
    });

    test('an answer that never came makes no second project', async () => {
        make('p1', 'Lamp');
        account.lose = true;
        await sync(laptop).catch(() => {});
        expect(isWaiting(EMAIL, 'p1')).toBe(true);
        // It went on here before the next try.
        make('p1', 'Lamp, more');
        await sync(laptop);
        await sync(laptop);
        expect(names(laptop)).toEqual(['Lamp, more']);
        expect(Object.keys(account.projects)).toEqual(['p1']);
        expect(account.projects.p1.project.projectName).toBe('Lamp, more');

        // The same while it was deleted here.
        make('p2', 'Bell');
        account.lose = true;
        await sync(laptop).catch(() => {});
        deleteProject(EMAIL, 'p2');
        await sync(laptop);
        expect(Object.keys(account.projects)).toEqual(['p1']);
    });

    test('a break in the middle of keeping both versions makes no third one', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        await sync(school);
        make('p1', 'School lamp');
        await sync(school);
        sitAt(laptop);
        make('p1', 'Home lamp');
        const {save} = account.api;
        account.api.save = () => Promise.reject(Object.assign(new Error('offline'), {code: 'offline'}));
        await sync(laptop).catch(() => {});
        account.api.save = save;
        await sync(laptop);
        expect(names(laptop)).toEqual(['Home lamp', 'School lamp (other computer)']);
        expect(Object.keys(account.projects).length).toBe(2);
    });

    test('a change during the sync is not overwritten', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        await sync(school);
        make('p1', 'School lamp');
        await sync(school);
        // The open project is written the moment the newer version arrives.
        let once = false;
        await sync(laptop, {
            saveOpen: () => {
                if (!once) {
                    once = true;
                    make('p1', 'Typing right now');
                }
            }
        });
        expect(names(laptop)).toEqual(['School lamp (other computer)', 'Typing right now']);
    });

    test('ready-made projects as they come, and empty ones, do not fill the account', async () => {
        const tpl = templateById('button-lamp');
        saveProject(EMAIL, {
            projectId: 'p1', projectName: 'Button Lamp 2', connections: tpl.connections, program: tpl.program,
            cloud: null, activeTemplateId: tpl.id, ai: null
        });
        await sync(laptop);
        expect([Object.keys(account.projects), isWaiting(EMAIL, 'p1')]).toEqual([[], false]);
        make('p1', 'My own lamp', {connections: tpl.connections, program: tpl.program, activeTemplateId: tpl.id});
        await sync(laptop);
        expect(Object.keys(account.projects)).toEqual(['p1']);
    });

    test('too big for the account: it stays here, is asked once, and goes when it is smaller', async () => {
        account.limit = 500;
        make('p1', 'Big', {program: [Object.assign({}, BLINK, {params: {text: 'x'.repeat(600)}})]});
        expect((await sync(laptop)).problem).toBe('too_big');
        expect(isWaiting(EMAIL, 'p1')).toBe(true);
        account.calls.length = 0;
        expect((await sync(laptop)).problem).toBe('too_big');
        expect(account.calls).toEqual(['list']);
        make('p1', 'Small');
        expect((await sync(laptop)).problem).toBe('');
        expect(isWaiting(EMAIL, 'p1')).toBe(false);
    });

    test('a browser without room says so and keeps what it has', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        await sync(school);
        make('p1', 'New lamp');
        await sync(school);
        laptop.full = true;
        expect((await sync(laptop)).problem).toBe('no_room');
        expect(names(laptop)).toEqual(['Lamp']);
    });

    test('a shared computer forgets the projects; the account keeps them', async () => {
        make('p1', 'Lamp');
        await sync(laptop);
        forgetProject(EMAIL);
        expect(Object.keys(laptop.data)).toEqual([]);
        await sync(laptop);
        expect(names(laptop)).toEqual(['Lamp']);
    });

    test('a page that is closing sends what is waiting, without asking first', async () => {
        make('p1', 'Lamp');
        await sync(laptop, {closing: true});
        expect(account.calls).toEqual(['save p1']);
        make('p1', 'Lamp 2');
        await sync(laptop, {closing: true});
        expect(account.projects.p1.project.projectName).toBe('Lamp 2');
        expect(linkOf(EMAIL, 'p1').rev).toBe(account.projects.p1.rev);
    });
});

describe('what goes to the account', () => {
    const cloud = {deviceId: 'd1', deviceName: 'Lamp', ssid: 'MyHomeWifi', email: EMAIL, intervalSec: 5};
    const taught = {
        kind: 'camera', look: 'hand', things: [{id: 't1', name: 'Fist'}, {id: 't2', name: 'Open'}],
        samples: [{thing: 't1', take: 0, f: [0.5]}, {thing: 't2', take: 1, f: [0.7]}], sig: 'hand'
    };

    test('no WiFi name, no email address, nothing the camera learned; this computer keeps its own', async () => {
        make('p1', 'Lamp', {cloud, ai: taught});
        await sync(laptop);
        const sent = JSON.stringify(account.projects);
        expect(sent).not.toMatch(/MyHomeWifi|ann@example|0\.5/);

        await sync(school);
        const there = openProject(EMAIL, 'p1');
        expect([there.cloud.deviceId, there.cloud.email, there.cloud.ssid]).toEqual(['d1', EMAIL, undefined]);
        expect([there.ai.things.length, there.ai.samples.length]).toEqual([2, 0]);

        // Changed at school; back on the laptop the examples of the things that are left are still there.
        make('p1', 'Lamp 2', {cloud: there.cloud, ai: Object.assign({}, there.ai, {things: there.ai.things.slice(0, 1)})});
        await sync(school);
        await sync(laptop);
        const here = storedProject(EMAIL, 'p1');
        expect(here.projectName).toBe('Lamp 2');
        expect(here.cloud.ssid).toBe('MyHomeWifi');
        expect(here.ai.samples).toEqual([taught.samples[0]]);
        expect(here.ai.sig).toBe('hand');
    });

    test('teaching the camera more is nothing to send', async () => {
        make('p1', 'Lamp', {ai: taught});
        await sync(laptop);
        make('p1', 'Lamp', {ai: Object.assign({}, taught, {samples: taught.samples.concat([{thing: 't1', take: 2, f: [0.6]}])})});
        expect(isWaiting(EMAIL, 'p1')).toBe(false);
    });

    test('the examples of the sensors go along', () => {
        const ai = {kind: 'sensors', things: [{id: 't1', name: 'Low'}], samples: [{thing: 't1', take: 0, f: [1]}], sig: 'pot'};
        expect(forAccount({v: 1, ai}).ai).toEqual(ai);
    });

    test('the code of a project is the same after the way there and back', () => {
        const content = forAccount({v: 1, board: 'tinkerbit-s3', projectName: 'Ömer 💡', connections: [LED], program: [BLINK], cloud, ai: taught});
        const back = JSON.parse(JSON.stringify(content));
        expect(hashOf(forAccount(back))).toBe(hashOf(content));
        expect(hashOf(forAccount(fromAccount(back, 5, EMAIL, {cloud, ai: taught})))).toBe(hashOf(content));
        expect(hashOf(forAccount(Object.assign({}, content, {projectName: 'Ömer'})))).not.toBe(hashOf(content));
    });
});

describe('asking the server', () => {
    const realFetch = global.fetch;
    afterEach(() => {
        global.fetch = realFetch;
    });
    const answers = (status, body) => {
        global.fetch = jest.fn(() => Promise.resolve({
            status, ok: status < 300, json: () => (body ? Promise.resolve(body) : Promise.reject(new Error('a page')))
        }));
    };
    const codeOf = promise => promise.then(said => said, err => err.code);

    test('says for which account it asks, and nothing personal in the address', async () => {
        answers(200, {projects: [], gone: []});
        await createApi('Ann@Example.com').list();
        const [address, options] = global.fetch.mock.calls[0];
        expect(address).toBe('/api/projects');
        expect(options.headers['x-tinkerbit-account']).toBe('ann%40example.com');
    });

    test('knows no server, no connection and no sign-in apart', async () => {
        const api = createApi(null);
        answers(404, null);
        expect(await codeOf(api.list())).toBe('off');
        answers(404, {code: 'off'});
        expect(await codeOf(api.list())).toBe('off');
        answers(401, {code: 'signed_out'});
        expect(await codeOf(api.list())).toBe('signed_out');
        answers(403, {code: 'other_account'});
        expect(await codeOf(api.list())).toBe('other_account');
        answers(502, null);
        expect(await codeOf(api.list())).toBe('offline');
        answers(429, {code: 'too_fast'});
        expect(await codeOf(api.save('p1', null, {}))).toBe('offline');
        global.fetch = () => Promise.reject(new Error('no net'));
        expect(await codeOf(api.list())).toBe('offline');
    });

    test('passes on what the account does not take', async () => {
        const api = createApi(null);
        // nginx answers this one with a page.
        answers(413, null);
        expect(await codeOf(api.save('p1', null, {}))).toEqual({code: 'too_big'});
        answers(409, {code: 'changed'});
        expect(await codeOf(api.save('p1', null, {}))).toEqual({code: 'changed'});
        answers(404, {code: 'gone'});
        expect(await codeOf(api.read('p1'))).toBe(null);
    });

    test('a page that is closing sends small projects along', async () => {
        const api = createApi(null);
        answers(200, {rev: 'r1', at: 1});
        await api.save('p1', null, {}, true);
        await api.save('p1', null, {text: 'x'.repeat(70000)}, true);
        expect(global.fetch.mock.calls.map(c => Boolean(c[1].keepalive))).toEqual([true, false]);
    });
});
