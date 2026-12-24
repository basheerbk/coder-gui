/** deploy/update.sh, with a stand-in for GitHub and a stand-in for the installer. */
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, beforeEach, test} from 'node:test';
import {fileURLToPath} from 'node:url';

// From PowerShell, "bash" on Windows would be the one of WSL.
const GIT_BASH = 'C:/Program Files/Git/bin/bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';
const SCRIPT = fileURLToPath(new URL('../deploy/update.sh', import.meta.url)).replace(/\\/g, '/');
const A = 'a'.repeat(40);
const B = 'b'.repeat(40);

let server;
let feed;
let base;
let published;
let downloads;

before(async () => {
    server = createServer((req, res) => {
        const body = published[req.url];
        if (req.url === '/site.tar.gz') downloads++;
        res.statusCode = body === undefined ? 404 : 200;
        res.end(body);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    feed = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

beforeEach(async t => {
    base = (await mkdtemp(join(tmpdir(), 'site-update-'))).replace(/\\/g, '/');
    published = {};
    downloads = 0;
    await mkdir(join(base, 'current/build'), {recursive: true});
    await writeFile(join(base, 'current/build/version.txt'), `${'0'.repeat(40)}\n`);
    await writeFile(join(base, 'install.sh'),
        'echo "$1" >>"$SITE_BASE/calls"\ncp "$2" "$SITE_BASE/got"\nexit "$(cat "$SITE_BASE/exit" 2>/dev/null || echo 0)"\n');
    t.after(() => rm(base, {recursive: true, force: true}));
});

const publish = (commit, {sum, bytes} = {}) => {
    const body = randomBytes(5000);
    published = {
        '/site.tar.gz': body,
        '/site.txt': `${commit} ${sum || createHash('sha256').update(body).digest('hex')} ${bytes || body.length}\n`
    };
    return body;
};
const update = (env = {}) => new Promise(resolve => {
    execFile(BASH, [SCRIPT], {
        env: {...process.env, SITE_BASE: base, SITE_FEED: feed, SITE_INSTALL: `${base}/install.sh`, ...env}
    }, (err, stdout, stderr) => resolve({code: err ? err.code : 0, text: stdout + stderr}));
});
const calls = async () => (existsSync(join(base, 'calls')) ? (await readFile(join(base, 'calls'), 'utf8')).trim().split('\n') : []);

test('says and does nothing while nothing is published', async () => {
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.deepEqual(await calls(), []);
});

test('installs a new version once, as a package of pages only', async () => {
    const body = publish(A);
    const first = await update();
    assert.equal(first.code, 0, first.text);
    assert.match(first.text, /aaaaaaaaaaaa is live/);
    assert.deepEqual(await calls(), ['--pages-only']);
    assert.ok(body.equals(await readFile(join(base, 'got'))));
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.equal(downloads, 1);
    assert.deepEqual(await readdir(join(base, 'update')), ['seen']);
});

test('leaves a version alone that deploy.sh already put live', async () => {
    await writeFile(join(base, 'current/build/version.txt'), `${A}\n`);
    publish(A);
    assert.deepEqual(await update(), {code: 0, text: ''});
    // A later version by hand is not replaced by the older one from GitHub either.
    await writeFile(join(base, 'current/build/version.txt'), `${B}\n`);
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.equal(downloads, 0);
});

test('refuses a package that is not the one announced, three times, and takes the next one', async () => {
    publish(A, {sum: 'c'.repeat(64)});
    for (let i = 1; i <= 3; i++) {
        const {code, text} = await update();
        assert.equal(code, 1);
        assert.match(text, new RegExp(`try ${i} of 3`));
    }
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.equal(downloads, 3);
    assert.deepEqual(await calls(), []);
    publish(B);
    assert.match((await update()).text, /bbbbbbbbbbbb is live/);
});

test('gives up after three tries when a version does not start', async () => {
    await writeFile(join(base, 'exit'), '1');
    publish(A);
    for (let i = 1; i <= 3; i++) assert.equal((await update()).code, 1);
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.equal((await calls()).length, 3);
    assert.deepEqual(await readdir(join(base, 'update')), ['seen']);
});

test('refuses a broken announcement, a huge package and an unsafe address', async () => {
    published = {'/site.txt': 'main; rm -rf / 12\n', '/site.tar.gz': 'x'};
    assert.equal((await update()).code, 1);
    publish(A, {bytes: 400 * 1024 * 1024});
    assert.equal((await update()).code, 1);
    assert.deepEqual(await update(), {code: 0, text: ''});
    assert.equal((await update({SITE_FEED: 'http://example.com'})).code, 1);
    assert.equal(downloads, 0);
    assert.deepEqual(await calls(), []);
});
