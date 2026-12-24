/**
 * /api/wish on the local dev server only: passes a wish to Google Gemini for a test, so that the key stays out
 * of the page. It is not in the website's build and not on the live server. Google's terms do not allow the
 * Gemini API in an app that people under 18 are likely to use, so it must stay that way.
 *
 * The key is GEMINI_API_KEY in .env.local (git ignores that file). It is read for each request: no restart.
 */
const fs = require('fs');
const path = require('path');

const ENV_FILE = path.resolve(__dirname, '../.env.local');
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
// The fast one first: it answers in about 5 seconds. The second steps in when the first is busy, too slow or gone.
// (gemini-flash-latest did not answer within 50 seconds on 2026-12-25.)
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];
const MAX_BODY = 60 * 1024;
const TIMEOUT_MS = 15000;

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

/** One question to one model: {text} or {code}. Codes: bad_key, limit, busy, no_model, blocked, cut, offline, failed. */
const askModel = async ({system, messages}, key, model, fetchFn) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    try {
        const res = await fetchFn(`${API}${encodeURIComponent(model)}:generateContent`, {
            method: 'POST',
            signal: stop.signal,
            headers: {'content-type': 'application/json', 'x-goog-api-key': key},
            body: JSON.stringify({
                systemInstruction: {parts: [{text: system}]},
                contents: messages.map(m => ({role: m.role === 'ai' ? 'model' : 'user', parts: [{text: m.text}]})),
                generationConfig: {responseMimeType: 'application/json'}
            })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            const said = String((data.error && data.error.message) || '');
            if (res.status === 401 || res.status === 403 || (res.status === 400 && /api key/i.test(said))) {
                return {code: 'bad_key'};
            }
            return {code: {404: 'no_model', 429: 'limit', 500: 'busy', 503: 'busy', 504: 'busy'}[res.status] || 'failed'};
        }
        const first = (data.candidates || [])[0];
        if (!first || (data.promptFeedback && data.promptFeedback.blockReason)) {
            return {code: 'blocked'};
        }
        const text = ((first.content && first.content.parts) || []).filter(p => !p.thought).map(p => p.text || '').join('');
        if (first.finishReason === 'MAX_TOKENS') {
            return {code: 'cut'};
        }
        return text ? {text} : {code: first.finishReason === 'STOP' ? 'failed' : 'blocked'};
    } catch (err) {
        return {code: err && err.name === 'AbortError' ? 'busy' : 'offline'};
    } finally {
        clearTimeout(timer);
    }
};

const askGemini = async (question, settings, fetchFn = fetch) => {
    if (!settings.GEMINI_API_KEY) {
        return {code: 'no_key'};
    }
    const models = settings.GEMINI_MODEL ? [settings.GEMINI_MODEL] : MODELS;
    let last = {code: 'failed'};
    for (const model of models) {
        last = await askModel(question, settings.GEMINI_API_KEY, model, fetchFn);
        if (['no_model', 'limit', 'busy'].indexOf(last.code) === -1) {
            return Object.assign({model}, last);
        }
    }
    return last;
};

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

module.exports = {addWishRoutes, askGemini, readSettings};
