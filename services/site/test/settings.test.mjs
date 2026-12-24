import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, test} from 'node:test';

import {createFileWaitlist} from '../../../lib/waitlist/store.mjs';
import {checkGoogle, cleanValue, importWaitlist, readEnv, setEnv} from '../tools/settings.mjs';

let folder;
let fake;
let asked = [];
let base;

before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'tb-settings-'));
    fake = http.createServer(async (req, res) => {
        let body = '';
        for await (const chunk of req) body += chunk;
        asked.push({path: req.url, auth: req.headers.authorization, body});
        if (req.url === '/pipeline') {
            res.end(JSON.stringify([{result: ['a@school.in', '1766500000000', 'b@school.in', '1766600000000']}]));
            return;
        }
        const right = new URLSearchParams(body).get('client_secret') === 'right-one';
        res.statusCode = right ? 400 : 401;
        res.end(JSON.stringify({error: right ? 'invalid_grant' : 'invalid_client'}));
    });
    await new Promise(resolve => fake.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${fake.address().port}`;
});
after(async () => {
    fake.close();
    fake.closeAllConnections();
    await rm(folder, {recursive: true});
});

test('a pasted value is cleaned up, and a strange one is refused', () => {
    assert.equal(cleanValue('  GOCSPX-abc_1 \n'), 'GOCSPX-abc_1');
    assert.equal(cleanValue('GOOGLE_CLIENT_SECRET="GOCSPX-abc"', 'GOOGLE_CLIENT_SECRET'), 'GOCSPX-abc');
    assert.equal(cleanValue('"https://x.upstash.io"'), 'https://x.upstash.io');
    assert.equal(cleanValue('AXabc=='), 'AXabc==');
    ['two words', 'a\nB=1', 'a"b', 'a\\b', '$(id)', '`id`'].forEach(value => assert.equal(cleanValue(value), null, value));
});

test('one setting changes, the others stay', async () => {
    const path = join(folder, 'env');
    await writeFile(path, '# note\nA=1\nGOOGLE_CLIENT_SECRET=\nB=x=y\n');
    await setEnv(path, 'GOOGLE_CLIENT_SECRET', 'new$&one');
    await setEnv(path, 'C', '3');
    assert.equal(await readFile(path, 'utf8'), '# note\nA=1\nGOOGLE_CLIENT_SECRET=new$&one\nB=x=y\nC=3\n');
    assert.deepEqual(readEnv(await readFile(path, 'utf8')), {A: '1', GOOGLE_CLIENT_SECRET: 'new$&one', B: 'x=y', C: '3'});
});

test('Google tells a right secret from a wrong one', async () => {
    const ask = secret => checkGoogle({id: 'id', secret, redirectUri: 'https://www.tinkerbit.io/api/auth/callback', url: `${base}/token`});
    assert.equal(await ask('right-one'), 'right');
    assert.equal(await ask('other'), 'wrong');
});

test('the old waitlist is copied once, with its dates', async () => {
    const file = join(folder, 'waitlist.jsonl');
    await createFileWaitlist(file).add('b@school.in', 5);
    asked = [];
    assert.deepEqual(await importWaitlist({url: `${base}/`, token: 't', file}), {found: 2, added: 1, total: 2});
    assert.deepEqual(asked.map(({path, auth}) => [path, auth]), [['/pipeline', 'Bearer t']]);
    assert.deepEqual(await importWaitlist({url: base, token: 't', file}), {found: 2, added: 0, total: 2});
    assert.deepEqual(await createFileWaitlist(file).all(), [['b@school.in', 5], ['a@school.in', 1766500000000]]);
});
