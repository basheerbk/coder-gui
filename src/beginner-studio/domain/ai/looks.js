import {BODY_FEATURES, HAND_FEATURES} from '../../../lib/vision/points';
import {PICTURE_FEATURES} from '../../../lib/vision/picture';

import {OBJECTS} from './objects';

/**
 * What the laptop's camera can look for. `taught` ones learn from examples; the others know their things already, so
 * the student only picks which ones count. `nothing` is the answer when there is none of them in the picture, and
 * `place` names what the program can follow (left-right, up-down, size).
 */
const LOOKS = [
    {
        id: 'hand',
        label: 'Hand',
        taught: true,
        one: 'sign',
        place: 'Hand',
        nothing: 'No hand',
        blurb: 'Draws the bones of your hand and learns signs, like a thumbs up.',
        examples: ['Thumbs up', 'Open hand', 'Fist', 'Peace'],
        features: HAND_FEATURES,
        sig: 'hand1',
        loads: 9
    },
    {
        id: 'body',
        label: 'Body',
        taught: true,
        one: 'pose',
        place: 'Person',
        nothing: 'Nobody',
        blurb: 'Draws a stick figure and learns poses, like arms up.',
        examples: ['Arms up', 'Arms down', 'Arms wide', 'Lean over'],
        features: BODY_FEATURES,
        sig: 'body1',
        loads: 8
    },
    {
        id: 'colour',
        label: 'Colour',
        one: 'colour',
        place: 'Colour',
        nothing: 'No colour',
        blurb: 'Finds red, green, blue and more.',
        known: [
            {id: 'red', name: 'Red', swatch: '#D3213B'},
            {id: 'orange', name: 'Orange', swatch: '#F28A1C'},
            {id: 'yellow', name: 'Yellow', swatch: '#F2D22E'},
            {id: 'green', name: 'Green', swatch: '#2E9E54'},
            {id: 'blue', name: 'Blue', swatch: '#2563D9'},
            {id: 'purple', name: 'Purple', swatch: '#8540C4'},
            {id: 'pink', name: 'Pink', swatch: '#EC4B9A'}
        ],
        start: ['red', 'green', 'blue'],
        loads: 0
    },
    {
        id: 'shape',
        label: 'Shape',
        one: 'shape',
        place: 'Shape',
        nothing: 'No shape',
        blurb: 'Finds circles, triangles and squares, drawn or cut out.',
        known: [
            {id: 'circle', name: 'Circle'},
            {id: 'triangle', name: 'Triangle'},
            {id: 'square', name: 'Square'},
            {id: 'rectangle', name: 'Rectangle'}
        ],
        start: ['circle', 'triangle', 'square'],
        loads: 0
    },
    {
        id: 'objects',
        label: 'Objects',
        one: 'object',
        place: 'Object',
        nothing: 'Nothing',
        blurb: `Knows ${OBJECTS.length} everyday things, like a cup or a phone.`,
        known: OBJECTS,
        start: ['cup', 'cell phone'],
        loads: 6
    },
    {
        id: 'text',
        label: 'Text',
        one: 'word',
        place: 'Word',
        nothing: 'No word',
        blurb: 'Reads big printed words, like STOP or GO.',
        words: ['STOP', 'GO'],
        loads: 5
    },
    {
        id: 'any',
        label: 'Teach it yourself',
        taught: true,
        one: 'thing',
        nothing: null,
        blurb: 'Learns the whole picture: a card, a toy, an empty chair.',
        examples: ['Red card', 'Empty view', 'Green card', 'My toy'],
        features: PICTURE_FEATURES,
        sig: '1',
        loads: 7
    }
];

/** How many things a look that knows them already can watch for at once; the board's answers go up to 8. */
const MAX_KNOWN = 8;

const lookById = id => LOOKS.find(l => l.id === id) || null;

/** The look of a project's AI, or null when it does not use the camera. Projects from before there was a choice taught it. */
const lookOf = ai => (ai && ai.kind === 'camera' ? lookById(ai.look) || lookById('any') : null);

/** The values that follow what the camera sees, 0-100. */
const PLACES = [
    {id: 'cameraX', py: 'ai.x', word: 'left–right', hint: '0 is left, 100 is right'},
    {id: 'cameraY', py: 'ai.y', word: 'up–down', hint: '0 is low, 100 is high'},
    {id: 'cameraSize', py: 'ai.size', word: 'size', hint: '0 is far away, 100 is close'}
];

const placeById = id => PLACES.find(p => p.id === id) || null;

/** The place values of a project's AI; none when its look says nothing about where things are. */
const placesOf = ai => {
    const look = lookOf(ai);
    return look && look.place ? PLACES.map(p => Object.assign({}, p, {label: `${look.place} ${p.word}`})) : [];
};

export {LOOKS, MAX_KNOWN, PLACES, lookById, lookOf, placeById, placesOf};
