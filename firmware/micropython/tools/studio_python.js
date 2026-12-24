/* eslint-disable no-console */
// Prints the MicroPython that Beginner Studio writes for every built-in template, plus "extra-"
// projects for what no template covers yet, as JSON:
//   {"<template id>": {"name": ..., "code": ...}}
// Usage (repo root): node firmware/micropython/tools/studio_python.js
const path = require('path');

const {SRC} = require('./require_studio');

const DOMAIN = path.join(SRC, 'beginner-studio', 'domain');
const {default: board} = require(path.join(DOMAIN, 'board.js'));
const {moduleById} = require(path.join(DOMAIN, 'modules.js'));
const {PORTS, isPortCompatible} = require(path.join(DOMAIN, 'ports.js'));
const {TEMPLATES} = require(path.join(DOMAIN, 'templates.js'));
const {generatePython, generatePythonRecorder} = require(path.join(DOMAIN, 'pycodegen.js'));
const {createBlock} = require(path.join(DOMAIN, 'tree.js'));
const {projectFrom} = require(path.join(DOMAIN, 'wish', 'answer.js'));
const {answerFromWords} = require(path.join(DOMAIN, 'wish', 'words.js'));

const front = {id: 'conn-front', moduleId: 'ultra', portId: 'D1', pin: '17'};
const back = {id: 'conn-back', moduleId: 'ultra', portId: 'D2', pin: '14', n: 2};
const twoDistance = {
    id: 'extra-two-distance',
    name: 'Two distance sensors',
    connections: [front, back],
    program: [front, back].map(({id}) => createBlock('read_distance', {cid: id}))
};

// Projects that between them plug every part into every jack that takes it, and use all its blocks.
const everyJack = () => {
    const left = [];
    board.parts.map(moduleById).filter(mod => !mod.onboard)
        .forEach(mod => PORTS.filter(port => isPortCompatible(port, mod))
            .forEach(port => left.push({mod, port})));
    const projects = [];
    while (left.length) {
        const connections = [];
        const program = [];
        PORTS.forEach(port => {
            const at = left.findIndex(todo => todo.port === port && !connections.some(c => c.moduleId === todo.mod.id));
            if (at === -1) {
                return;
            }
            const [{mod}] = left.splice(at, 1);
            const conn = {id: `conn-${port.id}`, moduleId: mod.id, portId: port.id, pin: port.pin};
            connections.push(conn);
            mod.actions.forEach(action => program.push(createBlock(action.type, {
                cid: conn.id,
                params: Object.assign({}, action.params)
            })));
        });
        const no = projects.length + 1;
        projects.push({id: `extra-jacks-${no}`, name: `Every part on every jack, ${no}`, connections, program});
    }
    return projects;
};

// Projects Studio builds from a wish.
const wishes = [
    'beep and flash a light if something comes closer than 15 cm',
    'show the temperature on the screen',
    'dim the lamp with a knob'
].filter(wish => answerFromWords(wish)).map((wish, i) => Object.assign({id: `extra-wish-${i + 1}`}, projectFrom(answerFromWords(wish)))).concat(
    // As an AI answers "a light I can dim from my phone, and an alert from the button".
    Object.assign({id: 'extra-wish-cloud'}, projectFrom({
        name: 'Phone Dimmer',
        parts: [{id: 'cloud1', part: 'cloud'}, {id: 'led1', part: 'led'}, {id: 'btn1', part: 'btn'}],
        program: [
            {do: 'set_brightness', part: 'led1', follow: 'cloud1.cloudSlider1'},
            {do: 'if', of: 'btn1', is: true, then: [{do: 'cloud_alert', part: 'cloud1', text: 'Ding dong'}]},
            {do: 'wait', seconds: 0.1}
        ]
    }))
);

const out = {};
TEMPLATES.concat(twoDistance, everyJack(), wishes).forEach(t => {
    out[t.id] = {
        name: t.name,
        // Edge AI templates come with their things named and no examples yet.
        code: generatePython(t.connections, t.program, {ai: t.ai})
    };
});
// The Edge AI recorders Studio puts on the board while a student teaches the AI.
const wand = TEMPLATES.find(t => t.id === 'ai-wand').connections;
const room = [['ultra', 'D1'], ['pir', 'D2'], ['mq2', 'A1']]
    .map(([moduleId, portId]) => ({id: `conn-${moduleId}`, moduleId, portId}));
[['motion', wand], ['sensors', room]].forEach(([kind, connections]) => {
    out[`extra-recorder-${kind}`] = {name: `${kind} recorder`, code: generatePythonRecorder(kind, connections)};
});
process.stdout.write(JSON.stringify(out));
