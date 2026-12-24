/**
 * Who may ask the AI, and how often.
 *   - The count is in memory: it starts again when the service does.
 *   - Who said to be 18 or older is kept in a file, one line per person: {"who": "...", "at": 1766500000000}
 */
import {appendFile, readFile} from 'node:fs/promises';

// A day ends at midnight in India.
const INDIA_MS = 5.5 * 3600 * 1000;
const dayOf = ms => new Date(ms + INDIA_MS).toISOString().slice(0, 10);

export function createUsage ({now = Date.now} = {}) {
    let day = '';
    let total = 0;
    let people = new Map();
    const personOf = who => {
        const today = dayOf(now());
        if (today !== day) {
            day = today;
            total = 0;
            // Someone whose question is on its way keeps that mark.
            people = new Map([...people].filter(([, p]) => p.busy).map(([id, p]) => [id, {count: 0, busy: p.busy, first: ''}]));
        }
        if (!people.has(who)) people.set(who, {count: 0, busy: false, first: ''});
        return people.get(who);
    };
    return {
        left: (who, perDay) => Math.max(0, perDay - personOf(who).count),
        /**
         * Before a question goes to the AI.
         * @param {string} who the account
         * @param {string[]} texts the messages: one for a wish; three when the AI has to correct its answer
         * @param {{perDay: number, totalPerDay: number}} limits for one person, and for everyone
         * @returns {string} '' when it may go, or a code
         */
        start (who, texts, {perDay, totalPerDay}) {
            const person = personOf(who);
            if (person.busy) return 'one_at_a_time';
            if (texts.length > 1) {
                // One correction belongs to a wish, and only to the wish it came with.
                if (!person.first || person.first !== texts[0]) return 'failed';
                person.first = '';
            } else {
                if (person.count >= perDay) return 'used_up';
                if (total >= totalPerDay) return 'all_used';
                person.count++;
                total++;
                person.first = texts[0];
            }
            person.busy = true;
            return '';
        },
        /** After it. A wish that never got an answer does not count. */
        end (who, texts, answered) {
            const person = personOf(who);
            person.busy = false;
            if (!answered && texts.length === 1 && person.count > 0) {
                person.count--;
                total--;
                person.first = '';
            }
        }
    };
}

export function createAdults (path) {
    let loading = null;
    const load = () => {
        if (!loading) {
            loading = readFile(path, 'utf8')
                .catch(err => {
                    if (err.code === 'ENOENT') return '';
                    throw err;
                })
                .then(text => new Set([...text.matchAll(/^\{"who":"([^"]+)"/gm)].map(found => found[1])));
            loading.catch(() => {
                loading = null;
            });
        }
        return loading;
    };
    return {
        has: async who => (await load()).has(who),
        async add (who, at = Date.now()) {
            const known = await load();
            if (known.has(who)) return;
            await appendFile(path, `${JSON.stringify({who, at})}\n`, {mode: 0o600});
            known.add(who);
        }
    };
}
