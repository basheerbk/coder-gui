/**
 * /api/wish on the local dev server only: passes a wish to Google Gemini, so that the key stays out of the page.
 * The live website has its own (api/wish.mjs), with sign-in and limits.
 *
 * The key is GEMINI_API_KEY in .env.local (git ignores that file). It is read for each request: no restart.
 */
const fs = require('fs');
const path = require('path');

const {askGemini} = require('../lib/wish/gemini.cjs');

const ENV_FILE = path.resolve(__dirname, '../.env.local');
const MAX_BODY = 60 * 1024;

const readSettings = (file = ENV_FILE) => {
    const out = {};
    let text = '';
    try {
        text = fs.readFileSync(file, 'utf8');
    } catch (err) {
        return out;
    }
    text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach(line => {
        const m = line.match(/^\s*(GEMINI_API_KEY|GEMINI_MODEL)\s*=\s*["']?([^"'\s]*)/);
        if (m && m[2]) {
            out[m[1]] = m[2];
        }
    });
    return out;
};

const isLocal = req => {
    const from = (req.socket && req.socket.remoteAddress) || '';
    const host = String(req.headers.host || '').replace(/:\d+$/, '');
    return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].indexOf(from) !== -1 &&
        ['localhost', '127.0.0.1', '[::1]'].indexOf(host) !== -1;
};

const readBody = req => new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BODY) {
            reject(new Error('too long'));
            return;
        }
        chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
});

const isQuestion = q => q && typeof q.system === 'string' && Array.isArray(q.messages) && q.messages.length > 0 &&
    q.messages.length <= 6 && q.messages.every(m => m && typeof m.text === 'string');

/** Adds GET (is there a key?) and POST (a wish) to the dev server. Only this computer may use them. */
const addWishRoutes = (app, settings = readSettings, fetchFn) => {
    app.use('/api/wish', async (req, res) => {
        const answer = (status, body) => {
            res.statusCode = status;
            res.setHeader('content-type', 'application/json');
            res.setHeader('cache-control', 'no-store');
            res.end(JSON.stringify(body));
        };
        if (!isLocal(req)) {
            answer(403, {code: 'not_here'});
            return;
        }
        if (req.method === 'GET') {
            answer(200, {ready: Boolean(settings().GEMINI_API_KEY)});
            return;
        }
        // Another website cannot send JSON here without asking first, and it is never told yes.
        if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] || '')) {
            answer(405, {code: 'failed'});
            return;
        }
        let question = null;
        try {
            question = JSON.parse(await readBody(req));
        } catch (err) {
            question = null;
        }
        if (!isQuestion(question)) {
            answer(400, {code: 'failed'});
            return;
        }
        answer(200, await askGemini(question, settings(), fetchFn));
    });
};

module.exports = {addWishRoutes, askGemini, isLocal, readSettings};
