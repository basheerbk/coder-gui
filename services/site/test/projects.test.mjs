import assert from 'node:assert/strict';
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, beforeEach, test} from 'node:test';

Object.assign(process.env, {
    NODE_ENV: 'production', AUTH_BASE_URL: 'https://www.tinkerbit.io', AUTH_SECRET: 'only-for-tests-only-for-tests-only-for-tests'
});
const {createServer} = await import('../src/server.mjs');
const {createSessionToken} = await import('../../../lib/auth/session.mjs');
const {createProjectStore, LIMITS} = await import('../../../lib/projects/store.mjs');

let server;
let folder;

const LAMP = {
    v: 1, board: 'tinkerbit-s3', projectName: 'Lampe für Ömer 💡', activeTemplateId: null, ai: null, cloud: null,
    connections: [{id: 'c1', moduleId: 'led', portId: 'D1', pin: '17'}], program: [{uid: 'b1', type: 'blink', params: {}}]
};
const called = projectName => Object.assign({}, LAMP, {projectName});

const send = async (who, method, query, body, headers = {}) => {
    const token = who ? await createSessionToken({sub: who, email: `${who}@Example.com`, name: 'Someone'}) : '';
    return new Promise((resolve, reject) => {
        const req = http.request({
            port: server.address().port, host: '127.0.0.1', path: `/api/projects${query}`, method,
            headers: Object.assign({
                'cookie': `tb_session=${token}`, 'content-type': 'application/json', 'x-tinkerbit-account': encodeURIComponent(`${who}@example.com`)
            }, headers)
        }, res => {
            let text = '';
            res.setEncoding('utf8');
            res.on('data', chunk => {
                text += chunk;
            });
            res.on('end', () => resolve({status: res.statusCode, body: text.startsWith('{') ? JSON.parse(text) : {text}}));
        });
        req.on('error', reject);
        req.end(body && JSON.stringify(body));
    });
};
const list = async who => (await send(who, 'GET', '')).body;
const read = (who, id) => send(who, 'GET', `?id=${id}`);
const save = (who, id, base, project = LAMP) => send(who, 'PUT', `?id=${id}`, {base, project});
const remove = (who, id, base) => send(who, 'DELETE', `?id=${id}&base=${base}`);

const filesIn = async dir => {
    const out = [];
    for (const entry of await readdir(dir, {withFileTypes: true, recursive: true})) {
        if (entry.isFile()) out.push(join(entry.parentPath || entry.path, entry.name));
    }
    return out;
};

before(async () => {
    server = createServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
});
beforeEach(async () => {
    if (folder) await rm(folder, {recursive: true, force: true});
    folder = await mkdtemp(join(tmpdir(), 'tb-projects-'));
    process.env.PROJECTS_DIR = folder;
});
after(async () => {
    server.close();
    server.closeAllConnections();
    await rm(folder, {recursive: true, force: true});
});

test('a project comes back on another computer as it was', async () => {
    assert.deepEqual(await list('ann'), {projects: [], gone: []});
    const saved = await save('ann', 'p1', null);
    assert.equal(saved.status, 200);
    const {projects} = await list('ann');
    assert.deepEqual(projects, [{id: 'p1', rev: saved.body.rev, at: saved.body.at}]);
    assert.deepEqual((await read('ann', 'p1')).body.project, LAMP);
});

test('nobody sees or changes the projects of someone else', async () => {
    const {rev} = (await save('ann', 'p1', null)).body;
    assert.deepEqual(await list('ben'), {projects: [], gone: []});
    assert.equal((await read('ben', 'p1')).status, 404);
    await remove('ben', 'p1', rev);
    await save('ben', 'p1', null, called('Ben’s'));
    assert.equal((await read('ann', 'p1')).body.project.projectName, LAMP.projectName);
});

test('without a sign-in there is nothing; a tab of another account is refused', async () => {
    assert.equal((await send('', 'GET', '')).status, 401);
    const other = await send('ann', 'PUT', '?id=p1', {base: null, project: LAMP}, {'x-tinkerbit-account': 'ben%40example.com'});
    assert.deepEqual([other.status, other.body.code], [403, 'other_account']);
    assert.equal((await send('ann', 'PUT', '?id=p1', {base: null, project: LAMP}, {'x-tinkerbit-account': ''})).status, 403);
    assert.deepEqual(await filesIn(folder), []);
});

test('another website cannot send anything here', async () => {
    assert.equal((await send('ann', 'PUT', '?id=p1', {base: null, project: LAMP}, {'content-type': 'text/plain'})).status, 415);
    assert.equal((await send('ann', 'POST', '?id=p1', {base: null, project: LAMP})).status, 405);
});

test('two computers: the second save on an old version is refused, and nothing is lost', async () => {
    const first = (await save('ann', 'p1', null)).body.rev;
    const second = (await save('ann', 'p1', first, called('From the laptop'))).body.rev;
    const late = await save('ann', 'p1', first, called('From the school'));
    assert.deepEqual([late.status, late.body.code], [409, 'changed']);
    assert.equal((await save('ann', 'p1', null, called('As if new'))).status, 409);
    assert.equal((await remove('ann', 'p1', first)).status, 409);
    const now = (await read('ann', 'p1')).body;
    assert.deepEqual([now.rev, now.project.projectName], [second, 'From the laptop']);
});

test('saves at the same moment: one wins, the others are told', async () => {
    const answers = await Promise.all(['a', 'b', 'c', 'd'].map(name => save('ann', 'p1', null, called(name))));
    assert.deepEqual(answers.map(a => a.status).sort(), [200, 409, 409, 409]);
    const many = await Promise.all(['p2', 'p3', 'p4', 'p5'].map(id => save('ann', id, null)));
    assert.deepEqual(many.map(a => a.status), [200, 200, 200, 200]);
    assert.equal((await list('ann')).projects.length, 5);
});

test('a deleted project is gone from the disk, and the other computers hear about it', async () => {
    const {rev} = (await save('ann', 'p1', null)).body;
    assert.equal((await filesIn(folder)).length, 2);
    assert.equal((await remove('ann', 'p1', rev)).status, 200);
    assert.deepEqual(await list('ann'), {projects: [], gone: ['p1']});
    assert.deepEqual((await filesIn(folder)).map(f => f.replace(/.*[\\/]/, '')), ['index.json']);
    assert.equal((await remove('ann', 'p1', rev)).status, 200);
    // Someone changed it on another computer: it comes back.
    assert.equal((await save('ann', 'p1', null)).status, 200);
    assert.deepEqual((await list('ann')).gone, []);
});

test('only the newest version stays on the disk', async () => {
    let rev = null;
    for (let i = 0; i < 4; i++) rev = (await save('ann', 'p1', rev, called(`v${i}`))).body.rev;
    assert.equal((await filesIn(folder)).length, 2);
});

test('no WiFi, no email, no keys and nothing the camera learned reaches the disk', async () => {
    const project = Object.assign({}, LAMP, {
        wifi: 'Home', secret: 'x',
        cloud: {deviceId: 'd1', deviceName: 'Lamp', ssid: 'MyHomeWifi', email: 'ann@example.com', password: 'pw-123', token: 'tok-123', labels: {a: 'Light'}},
        ai: {kind: 'camera', look: 'hand', things: [{id: 't1', name: 'Fist'}], samples: [{thing: 't1', take: 0, f: [0.123]}], sig: 'x'}
    });
    await save('ann', 'p1', null, project);
    const text = (await Promise.all((await filesIn(folder)).map(f => readFile(f, 'utf8')))).join('\n');
    assert.doesNotMatch(text, /MyHomeWifi|ann@example|pw-123|tok-123|0\.123|"wifi"|"secret"/i);
    const kept = (await read('ann', 'p1')).body.project;
    assert.deepEqual(kept.cloud, {deviceId: 'd1', deviceName: 'Lamp', labels: {a: 'Light'}});
    assert.deepEqual(kept.ai, {kind: 'camera', look: 'hand', things: [{id: 't1', name: 'Fist'}], samples: [], sig: null});
});

test('the examples of a sensor stay in the project', async () => {
    const ai = {kind: 'sensors', things: [{id: 't1', name: 'Low'}], samples: [{thing: 't1', take: 0, f: [1, 2]}], sig: 'pot'};
    await save('ann', 'p1', null, Object.assign({}, LAMP, {ai}));
    assert.deepEqual((await read('ann', 'p1')).body.project.ai, ai);
});

test('odd names, addresses and contents are refused', async () => {
    for (const id of ['..%2F..%2Fetc', 'a/b', 'A1', '', 'p'.repeat(41), 'index.json']) {
        assert.equal((await save('ann', id, null)).status, 400, id);
    }
    assert.equal((await send('ann', 'PUT', '?id=p1&id=p2', {base: null, project: LAMP})).status, 400);
    assert.equal((await send('ann', 'DELETE', '?id=p1')).status, 400);
    for (const body of [{}, {base: null}, {project: LAMP}, {base: null, project: []}, {base: 1, project: LAMP}, {base: null, project: {v: 2}}]) {
        assert.equal((await send('ann', 'PUT', '?id=p1', body)).status, 400);
    }
    // Names every object has.
    assert.equal((await read('ann', 'constructor')).status, 404);
    assert.deepEqual(await filesIn(folder), []);
});

test('a project that is too big is refused', async () => {
    const big = Object.assign({}, LAMP, {program: [{uid: 'b', type: 'print', params: {text: 'x'.repeat(LIMITS.bytes)}}]});
    const answer = await save('ann', 'p1', null, big);
    assert.deepEqual([answer.status, answer.body.code], [413, 'too_big']);
});

test('the limits for one account, and for the disk', async () => {
    const who = {sub: 'ann', email: 'ann@example.com'};
    const with_ = change => createProjectStore(folder, {limits: Object.assign({}, LIMITS, change)});
    const few = with_({projects: 1});
    assert.ok((await few.save(who, 'p1', null, LAMP)).rev);
    assert.equal((await few.save(who, 'p2', null, LAMP)).code, 'too_many');
    assert.equal((await with_({accountBytes: 300}).save(who, 'p2', null, LAMP)).code, 'full');
    assert.equal((await with_({freeDiskBytes: Number.MAX_SAFE_INTEGER}).save(who, 'p2', null, LAMP)).code, 'full');
    assert.equal((await few.list(who)).projects.length, 1);
});

test('a page that saves without end is slowed down, for its account only', async () => {
    let rev = null;
    let status = 200;
    let count = 0;
    while (status === 200 && count < LIMITS.changesPerMinute + 5) {
        const answer = await save('eve', 'p1', rev);
        ({status} = answer);
        rev = answer.body.rev;
        count++;
    }
    assert.deepEqual([status, count], [429, LIMITS.changesPerMinute + 1]);
    assert.equal((await save('ann', 'p1', null)).status, 200);
});

test('a broken index is an error, never an empty account', async () => {
    const {rev} = (await save('ann', 'p1', null)).body;
    const [index] = (await filesIn(folder)).filter(f => f.endsWith('index.json'));
    const good = await readFile(index, 'utf8');
    const realError = console.error;
    console.error = () => {};
    try {
        await writeFile(index, '{"v":1,');
        assert.equal((await send('ann', 'GET', '')).status, 500);
    } finally {
        console.error = realError;
    }
    await writeFile(index, good);
    assert.equal((await list('ann')).projects[0].rev, rev);
});

test('without a folder the account keeps nothing, and says so', async () => {
    delete process.env.PROJECTS_DIR;
    const answer = await send('ann', 'GET', '');
    assert.deepEqual([answer.status, answer.body.code], [404, 'off']);
});
