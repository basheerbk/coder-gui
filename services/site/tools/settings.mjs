/**
 * What deploy/settings.sh needs, on the server. Values come in on standard input, so they are never
 * part of a command line, and nothing here prints one.
 */
import {chmod, chown, readFile, rename, stat, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

import {createFileWaitlist, createRedisWaitlist} from '../../../lib/waitlist/store.mjs';

/** Takes a value as people paste it: with spaces around it, as NAME="value", or in quotes. */
export const cleanValue = (text, name = '') => {
    let value = String(text || '').trim();
    if (name && value.startsWith(`${name}=`)) value = value.slice(name.length + 1).trim();
    value = value.replace(/^(["'])(.*)\1$/, '$2').trim();
    return /^[A-Za-z0-9._~:/?#@!&()*+,;=%-]*$/.test(value) ? value : null;
};

export const readEnv = text => {
    const env = {};
    text.split(/\r?\n/).forEach(line => {
        const found = /^([A-Z0-9_]+)=(.*)$/.exec(line);
        if (found) env[found[1]] = found[2];
    });
    return env;
};

/** Writes one setting; an empty value keeps the name with nothing behind it. Owner and mode stay. */
export const setEnv = async (path, name, value) => {
    const lines = (await readFile(path, 'utf8')).replace(/\n*$/, '').split('\n');
    const at = lines.findIndex(line => line.startsWith(`${name}=`));
    if (at < 0) lines.push(`${name}=${value}`);
    else lines[at] = `${name}=${value}`;
    const {mode, uid, gid} = await stat(path);
    await writeFile(`${path}.new`, `${lines.join('\n')}\n`, {mode: 0o600});
    await chown(`${path}.new`, uid, gid);
    await chmod(`${path}.new`, mode & 0o777);
    await rename(`${path}.new`, path);
};

/** Asks Google with a made-up sign-in code: only the right secret gets as far as "wrong code". */
export const checkGoogle = async ({id, secret, redirectUri, url = 'https://oauth2.googleapis.com/token'}) => {
    const res = await fetch(url, {
        method: 'POST',
        body: new URLSearchParams({
            code: 'check', client_id: id, client_secret: secret, redirect_uri: redirectUri, grant_type: 'authorization_code'
        })
    });
    const {error} = await res.json().catch(() => ({}));
    if (error === 'invalid_grant') return 'right';
    return error === 'invalid_client' || error === 'unauthorized_client' ? 'wrong' : `unknown (${String(error || res.status).slice(0, 40)})`;
};

/** Asks Google for its list of models: only a key that works gets it. */
export const checkGemini = async (key, url = 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1') => {
    const res = await fetch(url, {headers: {'x-goog-api-key': key}});
    if (res.ok) return 'right';
    return [400, 401, 403].includes(res.status) ? 'wrong' : `unknown (${res.status})`;
};

export const importWaitlist = async ({url, token, file}) => {
    const from = await createRedisWaitlist({url: url.replace(/\/$/, ''), token}).all();
    const to = createFileWaitlist(file);
    let added = 0;
    for (const [email, at] of from) {
        if (await to.add(email, at)) added++;
    }
    return {found: from.length, added, total: (await to.all()).length};
};

const stdin = async () => {
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    return text;
};

const commands = {
    // set <env file> <NAME>
    async set (path, name) {
        const value = cleanValue(await stdin(), name);
        if (value === null) throw new Error('that does not look like a setting (spaces or quotes inside)');
        await setEnv(path, name, value);
    },
    // google <env file>: the secret on standard input
    async google (path) {
        const env = readEnv(await readFile(path, 'utf8'));
        const secret = cleanValue(await stdin(), 'GOOGLE_CLIENT_SECRET');
        if (!secret) throw new Error('that does not look like a secret (spaces or quotes inside)');
        console.log(await checkGoogle({
            id: env.GOOGLE_CLIENT_ID, secret, redirectUri: `${env.AUTH_BASE_URL}/api/auth/callback`
        }));
    },
    // gemini: the key on standard input
    async gemini () {
        const key = cleanValue(await stdin(), 'GEMINI_API_KEY');
        if (!key) throw new Error('that does not look like a key (spaces or quotes inside)');
        console.log(await checkGemini(key));
    },
    // import: OLD_KV_REST_API_URL, OLD_KV_REST_API_TOKEN and WAITLIST_FILE from the environment
    async import () {
        const {found, added, total} = await importWaitlist({
            url: process.env.OLD_KV_REST_API_URL, token: process.env.OLD_KV_REST_API_TOKEN, file: process.env.WAITLIST_FILE
        });
        console.log(`${found} emails in the old waitlist, ${added} copied now, ${total} on this server`);
    }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [name, ...args] = process.argv.slice(2);
    commands[name](...args).catch(err => {
        console.error(err.message);
        process.exit(1);
    });
}
