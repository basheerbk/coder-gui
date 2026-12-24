/**
 * Where the waitlist is kept: a file on our own server (WAITLIST_FILE), or Upstash Redis over its
 * REST API (no SDK). Both keep the first signup time of an email.
 */
import {appendFile, readFile} from 'node:fs/promises';

export const WAITLIST_KEY = 'waitlist:emails';

const HOUR_MS = 3600 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail (value) {
    const email = String(value || '').trim()
        .toLowerCase();
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
        return null;
    }
    return email;
}

const readLine = line => {
    try {
        const {email, at} = JSON.parse(line);
        return [email, at];
    } catch (err) {
        console.error('[waitlist] skipped a broken line');
        return null;
    }
};

/**
 * One line per signup: {"email": "...", "at": 1766500000000}
 * @param {string} path the file; it is made with the first signup
 * @returns {object} the waitlist
 */
export function createFileWaitlist (path) {
    const tries = new Map();
    let loading = null;
    const load = () => {
        if (!loading) {
            loading = readFile(path, 'utf8')
                .catch(err => {
                    if (err.code === 'ENOENT') return '';
                    throw err;
                })
                .then(text => new Map(text.split('\n').filter(Boolean)
                    .map(readLine)
                    .filter(Boolean)));
            loading.catch(() => {
                loading = null;
            });
        }
        return loading;
    };
    return {
        async attempts (ip) {
            const now = Date.now();
            for (const [key, entry] of tries) {
                if (entry.until <= now) tries.delete(key);
            }
            const entry = tries.get(ip) || {count: 0, until: now + HOUR_MS};
            entry.count++;
            tries.set(ip, entry);
            return entry.count;
        },
        async add (email, at = Date.now()) {
            const emails = await load();
            if (emails.has(email)) return false;
            emails.set(email, at);
            try {
                await appendFile(path, `${JSON.stringify({email, at})}\n`, {mode: 0o600});
            } catch (err) {
                emails.delete(email);
                throw err;
            }
            return true;
        },
        async all () {
            return [...await load()];
        }
    };
}

async function redisPipeline (config, commands) {
    const res = await fetch(`${config.url}/pipeline`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${config.token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(commands)
    });
    if (!res.ok) {
        throw new Error(`redis_http_${res.status}`);
    }
    const results = await res.json();
    return results.map(item => {
        if (item && item.error) {
            throw new Error(`redis_error_${item.error}`);
        }
        return item ? item.result : null;
    });
}

/**
 * One sorted set: member = lowercased email, score = first signup time (ms).
 * @param {{url: string, token: string}} config where the Redis is
 * @returns {object} the waitlist
 */
export function createRedisWaitlist (config) {
    return {
        async attempts (ip) {
            const rateKey = `waitlist:rl:${ip}`;
            const [count] = await redisPipeline(config, [['INCR', rateKey], ['EXPIRE', rateKey, HOUR_MS / 1000]]);
            return count;
        },
        async add (email, at = Date.now()) {
            const [added] = await redisPipeline(config, [['ZADD', WAITLIST_KEY, 'NX', at, email]]);
            return added !== 0;
        },
        async all () {
            const [flat] = await redisPipeline(config, [['ZRANGE', WAITLIST_KEY, 0, -1, 'WITHSCORES']]);
            const list = [];
            for (let i = 0; i < (flat || []).length; i += 2) list.push([flat[i], Number(flat[i + 1])]);
            return list;
        }
    };
}

const files = new Map();

/**
 * Vercel's Upstash integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*.
 * @returns {?object} the waitlist, or null when none is set up
 */
export function getWaitlist () {
    const path = process.env.WAITLIST_FILE;
    if (path) {
        if (!files.has(path)) files.set(path, createFileWaitlist(path));
        return files.get(path);
    }
    const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    return url && token ? createRedisWaitlist({url: url.replace(/\/$/, ''), token}) : null;
}

export async function readJsonBody (req, maxBytes = 10 * 1024) {
    if (req.body && typeof req.body === 'object') {
        return req.body;
    }
    if (typeof req.body === 'string') {
        try {
            return JSON.parse(req.body);
        } catch (err) {
            return {};
        }
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > maxBytes) {
            return {};
        }
        chunks.push(chunk);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    } catch (err) {
        return {};
    }
}

export function sendJson (res, status, payload) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}
