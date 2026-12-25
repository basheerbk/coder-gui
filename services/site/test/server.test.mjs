import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import http from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after, before, beforeEach, test} from 'node:test';

const SITE = 'https://www.tinkerbit.io';
Object.assign(process.env, {
    NODE_ENV: 'production',
    AUTH_BASE_URL: SITE,
    AUTH_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-client-secret'
});

const {createServer} = await import('../src/server.mjs');
const {settingProblems} = await import('../src/settings.mjs');
const {createSessionToken} = await import('../../../lib/auth/session.mjs');
const {createFileWaitlist} = await import('../../../lib/waitlist/store.mjs');

let server;
let folder;
let cookie;

// Not fetch(): it would tidy up addresses like "//other.site/x" before they are sent.
const ask = (path, {method = 'GET', headers = {}, body} = {}) => new Promise((resolve, reject) => {
    const req = http.request({port: server.address().port, host: '127.0.0.1', path, method, headers}, res => {
        let text = '';
        res.on('data', chunk => {
            text += chunk;
        });
        res.on('end', () => resolve({status: res.statusCode, headers: res.headers, text, file: res.headers['x-accel-redirect']}));
    });
    req.on('error', reject);
    req.end(body);
});
const signedIn = path => ask(path, {headers: {cookie}});
const join_ = (email, ip = '10.0.0.1', extra = {}) => ask('/api/waitlist', {
    method: 'POST',
    headers: {'content-type': 'application/json', 'x-forwarded-for': ip},
    body: JSON.stringify(Object.assign({email}, extra))
});

before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'tb-site-'));
    server = createServer({siteUrl: SITE});
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const token = await createSessionToken({sub: '1', email: 'student@example.com', name: 'Student'});
    cookie = `tb_session=${token}`;
});
after(async () => {
    server.close();
    server.closeAllConnections();
    await rm(folder, {recursive: true});
});
beforeEach(t => {
    delete process.env.ADVANCED_MODE;
    delete process.env.AUTH_DISABLED;
    delete process.env.WAITLIST_EXPORT_TOKEN;
    process.env.WAITLIST_FILE = join(folder, `${t.name.replace(/\W+/g, '-').slice(0, 40)}.jsonl`);
});

test('open pages are sent without a session', async () => {
    for (const [path, file] of [
        ['/', '/_page/index.html'], ['/index.html', '/_page/index.html'],
        ['/login', '/_app/login.html'], ['/login/', '/_app/login.html'], ['/login.html', '/_app/login.html'],
        ['/login?next=%2Fbeginner', '/_app/login.html'], ['/privacy', '/_page/privacy.html'],
        ['/start', '/_page/start.html'], ['/faq', '/_page/faq.html'], ['/faq/', '/_page/faq.html'],
        ['/contact', '/_page/contact.html'], ['/terms', '/_page/terms.html'], ['/shipping', '/_page/shipping.html']
    ]) {
        const res = await ask(path);
        assert.deepEqual([res.status, res.file], [200, file], path);
    }
});

test('every other page asks for sign-in first, then is sent', async () => {
    for (const [path, file] of [
        ['/choose', 'choose'], ['/choose/', 'choose'], ['/choose.html', 'choose'],
        ['/beginner', 'beginner'], ['/beginner/', 'beginner'], ['/beginner.html', 'beginner'],
        ['/iot', 'iot'], ['/iot/', 'iot'], ['/iot.html', 'iot'], ['/iot/board/abc', 'iot']
    ]) {
        const out = await ask(path);
        assert.equal(out.status, 302, path);
        assert.equal(out.file, undefined, path);
        assert.equal(out.headers.location, `${SITE}/login?next=${encodeURIComponent(path)}`);
        const forged = await ask(path, {headers: {cookie: `${cookie}x`}});
        assert.equal(forged.status, 302, `${path} with a changed cookie`);
        const inside = await signedIn(path);
        assert.deepEqual([inside.status, inside.file], [200, `/_app/${file}.html`], path);
    }
    assert.equal((await signedIn('/iot')).headers['cache-control'], 'no-cache');
    assert.equal((await ask('/iot/board/abc?tab=1')).headers.location,
        `${SITE}/login?next=${encodeURIComponent('/iot/board/abc?tab=1')}`);
});

test('other spellings of an address do not get around sign-in', async () => {
    for (const path of ['/%62eginner.html', '/beginner%2Ehtml', '/iot/../beginner.html', '/iot/%2e%2e/beginner.html']) {
        const res = await ask(path);
        assert.equal(res.status, 302, path);
        assert.ok(res.headers.location.startsWith(`${SITE}/login?`), res.headers.location);
    }
    for (const path of ['//beginner.html', '/Beginner', '/beginner.html/', '/_app/beginner.html', '/_page/beginner.html', '/beginner;x']) {
        const res = await ask(path);
        assert.deepEqual([res.status, res.file], [404, undefined], path);
    }
    assert.equal((await ask('/%E0%A4%A')).status, 400);
});

test('a visitor is never sent to another site', async () => {
    for (const path of ['//evil.example/beginner', '//evil.example/iot', '/iot//evil.example', '/beginner?next=//evil.example', '/ide/']) {
        const to = (await ask(path)).headers.location;
        assert.ok(!to || to.startsWith(`${SITE}/`), `${path} -> ${to}`);
    }
});

test('Advanced mode stays locked unless it is switched on', async () => {
    for (const path of ['/ide', '/ide/', '/ide.html', '/blocks-only.html', '/player.html', '/compatibility-testing.html']) {
        assert.equal((await signedIn(path)).headers.location, `${SITE}/beginner`, path);
    }
    process.env.ADVANCED_MODE = 'on';
    assert.equal((await signedIn('/ide')).file, '/_app/ide.html');
    assert.equal((await ask('/ide')).status, 302);
    assert.equal((await ask('/player.html')).file, '/_page/player.html');
});

test('sign-in cannot be switched off on the live site', async () => {
    process.env.AUTH_DISABLED = '1';
    assert.equal((await ask('/beginner')).status, 302);
    assert.equal((await ask('/api/auth/me')).status, 401);
});

test('the addresses are the same as on Vercel', async () => {
    process.env.ADVANCED_MODE = 'on';
    const {rewrites, headers} = JSON.parse(await readFile(new URL('../../../vercel.json', import.meta.url), 'utf8'));
    const pages = rewrites.filter(rule => rule.destination.endsWith('.html'));
    assert.ok(pages.length > 10);
    for (const {source, destination} of pages) {
        const res = await signedIn(source.replace(':path*', 'a/b'));
        assert.equal(res.file.replace(/^\/_(app|page)/, ''), destination, source);
        const noFrame = headers.some(rule => rule.source === source.replace(/(.)\/$/, '$1'));
        assert.equal(res.file.startsWith('/_app/'), noFrame, source);
    }
});

test('who is signed in', async () => {
    const out = await ask('/api/auth/me');
    assert.deepEqual([out.status, JSON.parse(out.text)], [401, {authenticated: false}]);
    const inside = JSON.parse((await signedIn('/api/auth/me')).text);
    assert.equal(inside.user.email, 'student@example.com');
});

test('Google sign-in starts, and an answer that was not asked for is refused', async () => {
    const res = await ask('/api/auth/google?next=/iot');
    const to = new URL(res.headers.location);
    assert.equal(to.host, 'accounts.google.com');
    assert.equal(to.searchParams.get('redirect_uri'), `${SITE}/api/auth/callback`);
    const [state] = res.headers['set-cookie'];
    assert.match(state, /^tb_oauth_state=.*HttpOnly; Secure/);
    const back = await ask(`/api/auth/callback?code=x&state=${to.searchParams.get('state')}`);
    assert.equal(back.headers.location, '/login?error=invalid');
    const denied = await ask('/api/auth/callback?error=access_denied');
    assert.equal(denied.headers.location, '/login?error=denied');
});

test('signing out clears the session', async () => {
    const res = await ask('/api/auth/logout', {method: 'POST', headers: {cookie}});
    assert.equal(res.status, 200);
    assert.match(res.headers['set-cookie'][0], /^tb_session=;.*Max-Age=0/);
});

test('waitlist: kept once per email, also after a restart', async () => {
    assert.deepEqual(JSON.parse((await join_(' Teacher@School.in ')).text), {ok: true, duplicate: false});
    assert.deepEqual(JSON.parse((await join_('teacher@school.in')).text), {ok: true, duplicate: true});
    assert.equal((await join_('not an email')).status, 400);
    assert.equal((await join_('bot@spam.example', '10.0.0.1', {company: 'Bot'})).status, 200);
    const again = createFileWaitlist(process.env.WAITLIST_FILE);
    assert.deepEqual((await again.all()).map(([email]) => email), ['teacher@school.in']);
    assert.equal(await again.add('teacher@school.in'), false);
});

test('waitlist: signups at the same moment are all kept', async () => {
    const answers = await Promise.all(Array.from({length: 30}, (_, i) => join_(`s${i % 20}@school.in`, `10.0.1.${i}`)));
    assert.equal(answers.filter(res => JSON.parse(res.text).duplicate === false).length, 20);
    const lines = (await readFile(process.env.WAITLIST_FILE, 'utf8')).trim().split('\n');
    assert.equal(new Set(lines.map(line => JSON.parse(line).email)).size, 20);
    assert.equal(lines.length, 20);
});

test('waitlist: ten tries an hour from one place', async () => {
    const seen = [];
    for (let i = 0; i < 12; i++) seen.push((await join_(`t${i}@school.in`, '10.0.0.9')).status);
    assert.deepEqual(seen, [...Array(10).fill(200), 429, 429]);
    assert.equal((await join_('other@school.in', '10.0.0.10')).status, 200);
});

test('waitlist export needs its token', async () => {
    await join_('=cmd@school.in');
    assert.equal((await ask('/api/waitlist-export')).status, 503);
    process.env.WAITLIST_EXPORT_TOKEN = 'a-long-test-token-123';
    assert.equal((await ask('/api/waitlist-export?token=wrong')).status, 401);
    const res = await ask('/api/waitlist-export', {headers: {authorization: 'Bearer a-long-test-token-123'}});
    assert.match(res.text, /^email,signed_up_at\n'=cmd@school\.in,20\d\d-/);
});

test('unknown addresses and methods', async () => {
    for (const path of ['/nothing', '/api/nothing', '/api/auth', '/constructor', '/healthz/x']) {
        assert.equal((await ask(path)).status, 404, path);
    }
    assert.equal((await ask('/login', {method: 'POST'})).status, 405);
    assert.equal((await ask('/healthz')).text, 'ok');
});

test('missing settings are named, never shown', () => {
    assert.deepEqual(settingProblems({AUTH_SECRET: 'short', AUTH_BASE_URL: SITE, WAITLIST_FILE: 'x', GOOGLE_CLIENT_ID: 'id'}),
        ['GOOGLE_CLIENT_SECRET is empty', 'AUTH_SECRET must be at least 32 characters']);
    assert.deepEqual(settingProblems(), []);
});
