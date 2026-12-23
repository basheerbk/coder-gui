/* eslint-disable no-console */
// Prints the MicroPython that Beginner Studio writes for every built-in template of a board, plus
// "extra-" projects for what no template covers yet, as JSON:
//   {"<template id>": {"name": ..., "code": ..., "gaps": [...]}}
// Usage (repo root): node firmware/micropython/tools/studio_python.js [board id]
const path = require('path');

const {SRC} = require('./require_studio');

const DOMAIN = path.join(SRC, 'beginner-studio', 'domain');
const {DEFAULT_BOARD, boardById, setActiveBoard} = require(path.join(DOMAIN, 'boards', 'index.js'));
const {moduleById} = require(path.join(DOMAIN, 'modules.js'));
const {isPortCompatible, portById} = require(path.join(DOMAIN, 'ports.js'));
const {templatesFor} = require(path.join(DOMAIN, 'templates.js'));
const {generatePython, generatePythonRecorder, micropythonGaps} = require(path.join(DOMAIN, 'pycodegen.js'));
const {createBlock} = require(path.join(DOMAIN, 'tree.js'));

const board = process.argv[2] ? boardById(process.argv[2]) : DEFAULT_BOARD;
if (!board) {
    throw new Error(`Studio has no board "${process.argv[2]}"`);
}
setActiveBoard(board.id);
const templates = templatesFor(board);

const hc05 = {id: 'conn-hc05', moduleId: 'hc05', portId: 'UART', pin: '3'};
const led = {id: 'conn-led', moduleId: 'led', portId: 'D13', pin: '33'};
const front = {id: 'conn-front', moduleId: 'ultra', portId: 'D1', pin: '17'};
const back = {id: 'conn-back', moduleId: 'ultra', portId: 'D2', pin: '14', n: 2};
const EXTRA = [{
    id: 'extra-hc05-echo',
    name: 'HC-05 echo',
    connections: [hc05, led],
    program: [
        createBlock('hc05_read', {cid: hc05.id}),
        createBlock('if_then', {
            params: {sensor: 'hc05Line', op: 'is', value: 0},
            children: [
                createBlock('hc05_send', {cid: hc05.id, params: {text: 'got it'}}),
                createBlock('turn_on', {cid: led.id})
            ]
        }),
        createBlock('wait', {params: {seconds: 0.2}})
    ]
}, {
    id: 'extra-two-distance',
    name: 'Two distance sensors',
    connections: [front, back],
    program: [front, back].map(({id}) => createBlock('read_distance', {cid: id}))
}];

// Projects that between them plug every part into every jack that takes it, and use all its blocks.
const everyJack = () => {
    const left = [];
    board.parts.map(moduleById).filter(mod => !mod.onboard)
        .forEach(mod => board.ports.filter(port => isPortCompatible(port, mod))
            .forEach(port => left.push({mod, port})));
    const projects = [];
    while (left.length) {
        const connections = [];
        const program = [];
        board.ports.forEach(port => {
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

// The Maker ESP32's templates already cover its jacks.
const extras = EXTRA
    .filter(t => t.connections.every(c => isPortCompatible(portById(c.portId), moduleById(c.moduleId))))
    .concat(board === DEFAULT_BOARD ? [] : everyJack());

const out = {};
templates.concat(extras).forEach(t => {
    out[t.id] = {
        name: t.name,
        // Edge AI templates come with their things named and no examples yet.
        code: generatePython(t.connections, t.program, {ai: t.ai}),
        gaps: micropythonGaps(t.connections, t.program)
    };
});
// The Edge AI recorders Studio puts on the board while a student teaches the AI.
['ai-wand', 'ai-room'].forEach(id => {
    const t = templates.find(x => x.id === id);
    if (t && t.ai) {
        out[`extra-recorder-${t.ai.kind}`] = {
            name: `${t.name} recorder`,
            code: generatePythonRecorder(t.ai.kind, t.connections),
            gaps: []
        };
    }
});
process.stdout.write(JSON.stringify(out));
