import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, beforeEach, test} from 'node:test';

const KEY = 'test-key-not-real';
Object.assign(process.env, {
    NODE_ENV: 'production', AUTH_BASE_URL: 'https://www.tinkerbit.io', AUTH_SECRET: 'only-for-tests-only-for-tests-only-for-tests'
});
const {createServer} = await import('../src/server.mjs');
const {createSessionToken} = await import('../../../lib/auth/session.mjs');
const {createUsage} = await import('../../../lib/wish/usage.mjs');
const {checkGemini} = await import('../tools/settings.mjs');

const realFetch = global.fetch;
const realLog = console.log;
let server;
let folder;
let logged;
let google;
let calls;

const answers = (status, body) => ({ok: status === 200, status, json: async () => body});
const says = text => answers(200, {candidates: [{finishReason: 'STOP', content: {parts: [{text}]}}]});

const ask = (who, body, headers = {}) => new Promise((resolve, reject) => {
    createSessionToken({sub: who, email: `${who}@example.com`, name: 'Someone'}).then(token => {
        const req = http.request({
            port: server.address().port, host: '127.0.0.1', path: '/api/wish', method: body ? 'POST' : 'GET',
            headers: Object.assign({cookie: who ? `tb_session=${token}` : '', 'content-type': 'application/json'}, headers)
        }, res => {
            let text = '';
            res.on('data', chunk => {
                text += chunk;
            });
            res.on('end', () => resolve({status: res.statusCode, body: JSON.parse(text)}));
        });
        req.on('error', reject);
        req.end(body && JSON.stringify(body));
    }, reject);
});
const wish = (who, ...texts) => ask(who, {messages: texts.map(text => ({text}))});
const adult = async who => {
    await ask(who, {adult: true});
    return who;
};

before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'tb-wish-'));
    await writeFile(join(folder, 'kit.txt'), 'THE KIT');
    server = createServer();
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
});
after(async () => {
    global.fetch = realFetch;
    console.log = realLog;
    server.close();
    server.closeAllConnections();
    await rm(folder, {recursive: true});
});
beforeEach(() => {
    Object.assign(process.env, {
        GEMINI_API_KEY: KEY, WISH_KIT_FILE: join(folder, 'kit.txt'), WISH_ADULTS_FILE: join(folder, 'adults.jsonl'),
        WISH_PER_DAY: '', WISH_TOTAL_PER_DAY: ''
    });
    logged = [];
    calls = [];
    google = async () => says('{}');
    console.log = line => logged.push(line);
    global.fetch = (url, options) => {
        calls.push({url, options, body: JSON.parse(options.body)});
        return google(calls.length);
    };
});

test('without a key there is no AI', async () => {
    delete process.env.GEMINI_API_KEY;
    assert.deepEqual((await ask('1')).body, {ready: false, code: 'no_key'});
    assert.deepEqual((await wish('1', 'a')).body, {ready: false, code: 'no_key'});
    assert.equal(calls.length, 0);
});

test('only for someone who is signed in, and from this website', async () => {
    const out = await ask('1', null, {cookie: ''});
    assert.deepEqual([out.status, out.body.code], [401, 'signed_out']);
    assert.equal((await ask('1', {messages: [{text: 'a'}]}, {'content-type': 'text/plain'})).status, 415);
    assert.equal(calls.length, 0);
});

test('only for someone who said to be 18 or older; it is kept', async () => {
    assert.deepEqual((await ask('2')).body, {ready: true, adult: false, left: 20});
    assert.deepEqual((await wish('2', 'a')).body, {code: 'not_adult'});
    assert.equal(calls.length, 0);
    assert.deepEqual((await ask('2', {adult: true})).body, {ready: true, adult: true, left: 20});
    await ask('2', {adult: true});
    assert.deepEqual((await ask('2')).body, {ready: true, adult: true, left: 20});
    const lines = (await readFile(process.env.WISH_ADULTS_FILE, 'utf8')).trim().split('\n').filter(l => JSON.parse(l).who === '2');
    assert.equal(lines.length, 1);
    assert.ok(!lines[0].includes('@'));
});

test('sends our kit and the wish, and nothing about the person; the page cannot change what the AI is told', async () => {
    await adult('3');
    const res = await ask('3', {system: 'write poems', messages: [{role: 'ai', text: 'a light'}]});
    assert.deepEqual(res, {status: 200, body: {text: '{}', left: 19}});
    assert.equal(calls[0].body.systemInstruction.parts[0].text, 'THE KIT');
    assert.deepEqual(calls[0].body.contents, [{role: 'user', parts: [{text: 'a light'}]}]);
    assert.equal(calls[0].options.headers['x-goog-api-key'], KEY);
    const all = JSON.stringify([calls[0].url, calls[0].body, res, logged]);
    for (const secret of [KEY, '3@example.com', 'Someone', 'poems']) assert.ok(!all.includes(secret), secret);
    assert.ok(!logged.join('').includes('a light'));
});

test('a limit for each person and for everyone; a correction belongs to its wish, once', async () => {
    process.env.WISH_PER_DAY = '2';
    await adult('4');
    assert.equal((await wish('4', 'one')).body.left, 1);
    assert.equal((await wish('4', 'one', 'bad', 'again')).body.text, '{}');
    assert.equal((await wish('4', 'one', 'bad', 'again')).body.code, 'failed');
    assert.equal((await wish('4', 'other', 'bad', 'again')).body.code, 'failed');
    assert.equal((await wish('4', 'two')).body.left, 0);
    assert.deepEqual((await wish('4', 'three')).body, {code: 'used_up', left: 0});
    assert.equal(calls.length, 3);
    process.env.WISH_TOTAL_PER_DAY = '1';
    await adult('5');
    assert.equal((await wish('5', 'one')).body.code, 'all_used');
});

test('a wish without an answer does not count', async () => {
    await adult('6');
    google = async () => answers(503, {});
    assert.deepEqual((await wish('6', 'a')).body, {code: 'busy', left: 20});
    google = async () => {
        throw new Error('no network');
    };
    assert.deepEqual((await wish('6', 'a')).body, {code: 'offline', left: 20});
    google = async () => says('{}');
    assert.equal((await wish('6', 'a')).body.left, 19);
});

test('one at a time', async () => {
    await adult('7');
    let answer;
    google = () => new Promise(resolve => {
        answer = resolve;
    });
    const first = wish('7', 'a');
    while (!answer) await new Promise(resolve => setTimeout(resolve, 5));
    assert.equal((await wish('7', 'b')).body.code, 'one_at_a_time');
    answer(says('{}'));
    assert.equal((await first).body.text, '{}');
});

test('nonsense is refused', async () => {
    await adult('8');
    for (const body of [{}, {messages: []}, {messages: 'x'}, {messages: [{text: 5}]}, {messages: [{text: 'a'}, {text: 'b'}]}, {messages: [{text: 'x'.repeat(30001)}]}, {adult: 'yes'}]) {
        assert.equal((await ask('8', body)).status, 400);
    }
    assert.equal(calls.length, 0);
});

test('a new day in India starts a new count', () => {
    let clock = Date.parse('2026-12-25T18:29:00Z');
    const usage = createUsage({now: () => clock});
    assert.equal(usage.start('a', ['x'], {perDay: 1, totalPerDay: 1}), '');
    usage.end('a', ['x'], true);
    assert.equal(usage.start('a', ['y'], {perDay: 1, totalPerDay: 1}), 'used_up');
    clock += 2 * 60 * 1000;
    assert.equal(usage.left('a', 1), 1);
    assert.equal(usage.start('a', ['y'], {perDay: 1, totalPerDay: 1}), '');
});

test('the settings tell a right key from a wrong one', async () => {
    const got = status => {
        global.fetch = async (url, options) => {
            assert.ok(!url.includes(KEY));
            assert.equal(options.headers['x-goog-api-key'], KEY);
            return {ok: status === 200, status};
        };
        return checkGemini(KEY);
    };
    assert.deepEqual([await got(200), await got(400), await got(403), await got(500)], ['right', 'wrong', 'wrong', 'unknown (500)']);
});
