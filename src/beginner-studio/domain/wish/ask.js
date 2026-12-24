import {portById} from '../ports';

import {describeProject, projectFrom, readAnswer} from './answer';
import {kitText} from './kit';
import {answerFromWords, closeTo} from './words';

/**
 * From a wish to a project. With a test AI (only on a developer's own computer, tools/wish-dev-server.js) the
 * AI answers; without one Studio goes by the words. Both answers pass the same checks.
 */

const PATH = '/api/wish';
const MAX_WISH = 300;
// The AI hears once what was wrong with its answer.
const TRIES = 2;
// ... but not after a slow first answer: nobody waits a minute.
const PATIENCE_MS = 15000;
// How much of the chat goes along, so that "a bit slower again" makes sense.
const REMEMBER = 6;
const HAS_AI = process.env.NODE_ENV !== 'production';

const TROUBLE = {
    bad_key: 'Google does not accept the key in .env.local.',
    limit: 'The free AI has no answers left for now. Try again in a minute, or tomorrow.',
    busy: 'The AI is busy.',
    blocked: 'The AI did not want to answer this.',
    offline: 'The AI cannot be reached.'
};

/** Is there an AI to ask? */
const aiReady = async () => {
    if (!HAS_AI) {
        return false;
    }
    try {
        const res = await fetch(PATH);
        return res.ok && (await res.json()).ready === true;
    } catch (err) {
        return false;
    }
};

const post = async question => {
    try {
        const res = await fetch(PATH, {
            method: 'POST',
            headers: {'content-type': 'application/json'},
            body: JSON.stringify(question)
        });
        return await res.json();
    } catch (err) {
        return {code: 'offline'};
    }
};

const partsNow = now => now.parts.map(p => Object.assign({jack: (portById(now.keep[p.id].portId) || {}).label}, p));

const wishText = (wish, now, earlier) => [
    now ? `The project now:\n${JSON.stringify({parts: partsNow(now), program: now.program})}` : '',
    now && earlier.length ? `The chat so far:\n${earlier.slice(-REMEMBER).map(m => `${m.from === 'me' ? 'Student' : 'You'}: ${JSON.stringify(m.text)}`).join('\n')}` : '',
    now ? 'If the student wants a change, keep the ids of the parts and answer with the whole changed project. If it is a question, only answer it.' : '',
    `The student's ${now ? 'message' : 'wish'}:\n${JSON.stringify(wish)}`
].filter(Boolean).join('\n\n');

/** {project} | {no} | {trouble}, with the AI. */
const askAi = async (wish, now, earlier) => {
    const messages = [{role: 'student', text: wishText(wish, now, earlier)}];
    const start = Date.now();
    for (let i = 0; i < TRIES && Date.now() - start < PATIENCE_MS; i++) {
        const said = await post({system: kitText(), messages}); // eslint-disable-line no-await-in-loop
        if (!said.text) {
            return {trouble: TROUBLE[said.code] || 'The AI gave no answer.'};
        }
        const made = projectFrom(readAnswer(said.text), now ? now.keep : {});
        if (made.no) {
            return {no: made.no};
        }
        if (!made.problems) {
            return {project: made};
        }
        messages.push(
            {role: 'ai', text: said.text.slice(0, 8000)},
            {role: 'student', text: `Studio could not use that:\n- ${made.problems.join('\n- ')}\nAnswer again with the whole corrected JSON object.`}
        );
    }
    return {trouble: 'The AI’s answer did not fit your kit.'};
};

const byWords = wish => {
    const answer = answerFromWords(wish);
    const made = answer ? projectFrom(answer) : null;
    return made && !made.problems ? made : null;
};

/**
 * @param {string} wish what the student typed
 * @param {object} [open] {connections, program} of the open project, to change it
 * @param {boolean} [ai] is there an AI (aiReady)
 * @param {Array} [earlier] the chat before this: {from: 'me' or 'ai', text}
 * @returns {Promise<{project, by, note}|{no, close}>} by is "ai" or "words"; `note` is why the AI was not
 *   used; `no` says why nothing was built, or answers a question, and `close` are ready-made projects that come near
 */
const buildWish = async (wish, open, ai, earlier = []) => {
    const text = String(wish || '').trim().slice(0, MAX_WISH);
    const now = open ? describeProject(open.connections, open.program) : null;
    if (open && !now) {
        return {no: 'This project uses what the board learned under “AI” at the top. I cannot change those projects yet.', close: []};
    }
    const told = ai ? await askAi(text, now, earlier) : {};
    if (told.project) {
        return {project: told.project, by: 'ai'};
    }
    if (told.no) {
        return {no: told.no, close: open ? [] : closeTo(text)};
    }
    if (open) {
        return {no: `${told.trouble || 'Changing a project by wish needs the AI.'} Your project is as it was.`, close: []};
    }
    const project = byWords(text);
    if (project) {
        return {project, by: 'words', note: told.trouble || ''};
    }
    const why = told.trouble || 'I did not understand that. Say what should happen, and when: “beep when something is close”.';
    return {no: why, close: closeTo(text)};
};

export {MAX_WISH, aiReady, buildWish};
