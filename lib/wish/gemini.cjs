/**
 * One question to Google Gemini. Used by the website's service (api/wish.mjs) and by the local dev server
 * (tools/wish-dev-server.js). CommonJS, so that both can load it.
 *
 * Google's terms: the Gemini API is for people of 18 and older, and not for a website or app that people under 18
 * are likely to use.
 */
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
// The fast one first: it answers in about 5 seconds. The second steps in when the first is busy, too slow or gone.
// (gemini-flash-latest did not answer within 50 seconds on 2026-12-25.)
const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash'];

/** One question to one model: {text} or {code}. Codes: bad_key, limit, busy, no_model, blocked, cut, offline, failed. */
const askModel = async ({system, messages}, key, model, fetchFn, timeoutMs) => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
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

/**
 * @param {{system: string, messages: Array<{role: string, text: string}>}} question role is "student" or "ai"
 * @param {{GEMINI_API_KEY: string, GEMINI_MODEL: string}} settings the key, and a model to use instead of ours
 * @param {Function} fetchFn how to reach Google
 * @param {number} timeoutMs for each model
 * @returns {Promise<{text, model}|{code, model}>} the answer, or why there is none
 */
const askGemini = async (question, settings, fetchFn = fetch, timeoutMs = 15000) => {
    if (!settings.GEMINI_API_KEY) {
        return {code: 'no_key'};
    }
    const models = settings.GEMINI_MODEL ? [settings.GEMINI_MODEL] : MODELS;
    let last = {code: 'failed'};
    for (const model of models) {
        last = await askModel(question, settings.GEMINI_API_KEY, model, fetchFn, timeoutMs);
        if (['no_model', 'limit', 'busy'].indexOf(last.code) === -1) {
            return Object.assign({model}, last);
        }
    }
    return last;
};

module.exports = {askGemini};
