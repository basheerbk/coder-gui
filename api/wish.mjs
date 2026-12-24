/**
 * /api/wish: passes what someone typed in Studio's wish box or Helper to Google Gemini, so that the key stays here.
 *   GET                      {ready, adult, left}
 *   POST {adult: true}       "I am 18 or older"; Google asks for that
 *   POST {messages: [...]}   {text, left} or {code, left}
 * There is no AI until GEMINI_API_KEY is set; Studio then goes by the words. What the AI is told about the kit is
 * ours (lib/wish/kit.txt, made by services/site/deploy/build.sh), so nobody can use the key for something else.
 */
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

import {readSessionFromRequest} from '../lib/auth/session.mjs';
import {readJsonBody, sendJson} from '../lib/waitlist/store.mjs';
import gemini from '../lib/wish/gemini.cjs';
import {createAdults, createUsage} from '../lib/wish/usage.mjs';

const MAX_BODY = 60 * 1024;
const MAX_TEXT = 30000;
// Two models one after the other stay below nginx's 30 seconds.
const TIMEOUT_MS = 12000;

const usage = createUsage();
const files = new Map();
const adultsIn = path => {
    if (!files.has(path)) files.set(path, createAdults(path));
    return files.get(path);
};

let kit = null;
const readKit = async () => {
    if (!kit) kit = await readFile(process.env.WISH_KIT_FILE || new URL('../lib/wish/kit.txt', import.meta.url), 'utf8').catch(() => '');
    return kit;
};

const numberOr = (value, fallback) => (/^\d+$/.test(value || '') ? Number(value) : fallback);

/** A wish, or a wish, the AI's answer and what was wrong with it. */
const textsOf = body => {
    const texts = (Array.isArray(body.messages) ? body.messages : []).map(m => m && m.text);
    const fine = (texts.length === 1 || texts.length === 3) && texts.every(t => typeof t === 'string' && t) &&
        texts.join('').length <= MAX_TEXT;
    return fine ? texts : null;
};

export default async function handler (req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST');
        sendJson(res, 405, {code: 'failed'});
        return;
    }
    // Another website cannot send JSON here without asking first, and it is never told yes.
    if (req.method === 'POST' && !/^application\/json\b/.test(req.headers['content-type'] || '')) {
        sendJson(res, 415, {code: 'failed'});
        return;
    }
    const user = await readSessionFromRequest(req);
    if (!user) {
        sendJson(res, 401, {ready: false, code: 'signed_out'});
        return;
    }

    const {GEMINI_API_KEY, GEMINI_MODEL, STATE_DIRECTORY} = process.env;
    const adultsFile = process.env.WISH_ADULTS_FILE || (STATE_DIRECTORY && join(STATE_DIRECTORY, 'ai-adults.jsonl'));
    const system = await readKit();
    if (!GEMINI_API_KEY || !system || !adultsFile) {
        sendJson(res, 200, {ready: false, code: 'no_key'});
        return;
    }
    const adults = adultsIn(adultsFile);
    const limits = {perDay: numberOr(process.env.WISH_PER_DAY, 20), totalPerDay: numberOr(process.env.WISH_TOTAL_PER_DAY, 300)};
    const left = () => usage.left(user.sub, limits.perDay);

    if (req.method === 'GET') {
        sendJson(res, 200, {ready: true, adult: await adults.has(user.sub), left: left()});
        return;
    }
    const body = await readJsonBody(req, MAX_BODY);
    if (body.adult === true) {
        await adults.add(user.sub);
        sendJson(res, 200, {ready: true, adult: true, left: left()});
        return;
    }
    if (!await adults.has(user.sub)) {
        sendJson(res, 403, {code: 'not_adult'});
        return;
    }
    const texts = textsOf(body);
    if (!texts) {
        sendJson(res, 400, {code: 'failed'});
        return;
    }
    const no = usage.start(user.sub, texts, limits);
    if (no) {
        sendJson(res, 429, {code: no, left: left()});
        return;
    }
    const start = Date.now();
    let said = {code: 'failed'};
    try {
        said = await gemini.askGemini({
            system, messages: texts.map((text, i) => ({role: i % 2 ? 'ai' : 'student', text}))
        }, {GEMINI_API_KEY, GEMINI_MODEL}, fetch, TIMEOUT_MS);
    } finally {
        usage.end(user.sub, texts, Boolean(said.text) || said.code === 'blocked');
    }
    // Never who asked, nor what.
    console.log(JSON.stringify({event: 'wish', result: said.text ? 'ok' : said.code, model: said.model, ms: Date.now() - start}));
    sendJson(res, 200, said.text ? {text: said.text, left: left()} : {code: said.code, left: left()});
}
