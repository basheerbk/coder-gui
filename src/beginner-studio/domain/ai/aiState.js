import {AI_KINDS, AI_LIMITS, isTaught, kindById, nextThingName, thingLimit, thingNameProblem} from './aiKinds';
import {MAX_KNOWN, lookById, lookOf} from './looks';

const MAX_FEATURES = 64;

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A fresh AI that has not learned anything yet. */
const emptyAi = (kind, look) => Object.assign(
    {kind: kindById(kind) ? kind : null, things: [], samples: [], sig: null},
    kind === 'camera' ? {look: lookById(look) ? look : 'any'} : {}
);

/** The things a look knows by itself, as things of a project. */
const knownThings = (look, ids) => ids.map(id => look.known.find(k => k.id === id)).filter(Boolean)
    .map(({id, name}) => ({id, name}));

/**
 * A saved or loaded AI with anything broken dropped (unknown things, odd lengths, too many
 * examples), or null when there is nothing usable.
 */
const cleanAi = raw => {
    if (!isObject(raw)) {
        return null;
    }
    const base = emptyAi(raw.kind, raw.look);
    const look = lookOf(base);
    const things = [];
    (Array.isArray(raw.things) ? raw.things : []).forEach(t => {
        if (things.length >= thingLimit(base) || !isObject(t) || typeof t.id !== 'string' || !t.id ||
            typeof t.name !== 'string' || things.some(o => o.id === t.id) || thingNameProblem(t.name, things) ||
            (look && look.known && !look.known.some(k => k.id === t.id))) {
            return;
        }
        things.push({id: t.id.slice(0, 40), name: t.name.trim()});
    });
    const ids = {};
    things.forEach(t => {
        ids[t.id] = 0;
    });
    let length = 0;
    const samples = [];
    (Array.isArray(raw.samples) && isTaught(base) ? raw.samples : []).forEach(s => {
        if (!isObject(s) || !Object.prototype.hasOwnProperty.call(ids, s.thing) || !Array.isArray(s.f) ||
            !s.f.length || s.f.length > MAX_FEATURES || s.f.some(v => typeof v !== 'number' || !Number.isFinite(v)) ||
            ids[s.thing] >= AI_LIMITS.maxExamples) {
            return;
        }
        length = length || s.f.length;
        if (s.f.length !== length) {
            return;
        }
        ids[s.thing]++;
        samples.push({thing: s.thing, take: Number.isInteger(s.take) && s.take >= 0 ? s.take : 0, f: s.f.slice()});
    });
    return Object.assign(base, {
        things,
        samples,
        sig: samples.length && typeof raw.sig === 'string' ? raw.sig.slice(0, 300) : null
    });
};

/** Keeps saved projects small: 4 decimals is finer than the sensors can tell apart. */
const roundFeatures = f => f.map(v => Math.round(v * 10000) / 10000);

const withThings = (ai, things) => Object.assign({}, ai, {things});

/** Switching kind keeps the names but drops the examples (they were made with other parts). */
const setKind = (ai, kind, look) => {
    if (!kindById(kind)) {
        return ai;
    }
    const next = emptyAi(kind, look);
    if (ai && ai.kind === kind && ai.look === next.look) {
        return ai;
    }
    // A colour or a word is nothing to teach, and the other way round.
    return Object.assign(next, {things: ai && isTaught(ai) && isTaught(next) ? ai.things : []});
};

/**
 * Picks a kind and has two things ready to teach. Example names of the other kind (a "Wave" is nothing for the light
 * sensor) are swapped; names the student typed stay. The ids stay too, because If blocks point to them.
 * @param {object|null} ai project AI
 * @param {string} kind motion | sensors | camera
 * @param {Function} makeId a new id for each thing that is added
 * @param {string} [look] what the camera looks for
 * @returns {object} the AI, the same one when nothing changes
 */
const startKind = (ai, kind, makeId, look) => {
    const next = setKind(ai, kind, look);
    if (next === ai || !kindById(kind)) {
        return next;
    }
    const camera = lookOf(next);
    if (camera && !camera.taught) {
        // It works right away with a few things; the student changes them in step 2.
        return withThings(next, camera.known ?
            knownThings(camera, camera.start) :
            camera.words.map(name => ({id: makeId(), name})));
    }
    const mineToo = camera ? camera.examples : kindById(kind).examples;
    const others = AI_KINDS.reduce((all, k) => all.concat(k.examples), []).filter(name => mineToo.indexOf(name) === -1);
    const mine = next.things.filter(t => others.indexOf(t.name) === -1);
    const things = next.things.map(t => {
        if (mine.indexOf(t) !== -1) {
            return t;
        }
        const named = Object.assign({}, t, {name: nextThingName(kind, mine, next.look)});
        mine.push(named);
        return named;
    });
    while (things.length < AI_LIMITS.minThings) {
        things.push({id: makeId(), name: nextThingName(kind, things, next.look)});
    }
    return withThings(next, things);
};

const addThing = (ai, id, name) => {
    const base = ai || emptyAi(null);
    if (base.things.length >= thingLimit(base) || thingNameProblem(name, base.things)) {
        return base;
    }
    return withThings(base, base.things.concat([{id, name: String(name).trim()}]));
};

/** Adds or takes away something the look knows by itself. The order is the look's own, so it says nothing about the clicks. */
const toggleKnown = (ai, id) => {
    const look = lookOf(ai);
    if (!look || !look.known || !look.known.some(k => k.id === id)) {
        return ai;
    }
    const has = ai.things.some(t => t.id === id);
    if (!has && ai.things.length >= MAX_KNOWN) {
        return ai;
    }
    const ids = has ? ai.things.map(t => t.id).filter(other => other !== id) : ai.things.map(t => t.id).concat(id);
    return withThings(ai, knownThings(look, look.known.map(k => k.id).filter(k => ids.indexOf(k) !== -1)));
};

const renameThing = (ai, id, name) => {
    if (!ai || thingNameProblem(name, ai.things, id)) {
        return ai;
    }
    return withThings(ai, ai.things.map(t => (t.id === id ? Object.assign({}, t, {name: String(name).trim()}) : t)));
};

const removeThing = (ai, id) => {
    if (!ai) {
        return ai;
    }
    const samples = ai.samples.filter(s => s.thing !== id);
    return Object.assign({}, ai, {
        things: ai.things.filter(t => t.id !== id),
        samples,
        sig: samples.length ? ai.sig : null
    });
};

const clearThing = (ai, id) => {
    if (!ai) {
        return ai;
    }
    const samples = ai.samples.filter(s => s.thing !== id);
    return Object.assign({}, ai, {samples, sig: samples.length ? ai.sig : null});
};

/**
 * Adds one recording of a thing as a single step. Examples made with other parts (another
 * signature or length) replace the old ones, which could not be mixed with them.
 */
const addTake = (ai, thingId, examples, sig) => {
    if (!ai || !ai.things.some(t => t.id === thingId) || !examples.length) {
        return ai;
    }
    const length = examples[0].length;
    const fresh = ai.sig !== sig || ai.samples.some(s => s.f.length !== length);
    const kept = fresh ? [] : ai.samples;
    const have = kept.filter(s => s.thing === thingId).length;
    const room = Math.max(0, AI_LIMITS.maxExamples - have);
    const take = kept.reduce((max, s) => Math.max(max, s.take), -1) + 1;
    const added = examples
        .filter(f => f.length === length)
        .slice(0, room)
        .map(f => ({thing: thingId, take, f: roundFeatures(f)}));
    if (!added.length) {
        return ai;
    }
    return Object.assign({}, ai, {samples: kept.concat(added), sig});
};

export {addTake, addThing, cleanAi, clearThing, emptyAi, removeThing, renameThing, setKind, startKind, toggleKnown};
