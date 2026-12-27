/* eslint-disable no-undef, no-console */
// Teaches the Sensors AI two things, like a student on the Edge AI page, for tests/test_studio_programs.py.
//   node studio_teach.js <part> <jack>          prints the recorder Studio puts on the board
//   node studio_teach.js <part> <jack> <json>   [[examples of Low], [examples of High]]: prints {code, model} of a
//                                               program that turns an LED in D1 on for High
const path = require('path');
const {SRC} = require('./require_studio');

const from = file => require(path.join(SRC, 'beginner-studio', 'domain', file));
const {aiProblem, aiSignature} = from('ai/aiKinds');
const {addTake, startKind} = from('ai/aiState');
const {aiModelBytes} = from('ai/aiPython');
const {generatePython, generatePythonRecorder} = from('pycodegen');
const {createBlock} = from('tree');

const [part, jack, examples] = process.argv.slice(2);
const connections = [{id: 'sensor', moduleId: part, portId: jack}, {id: 'led', moduleId: 'led', portId: 'D1'}];
if (examples) {
    const ids = ['low', 'high'];
    let ai = startKind(null, 'sensors', () => ids.shift());
    JSON.parse(examples).forEach((rows, i) => {
        ai = addTake(ai, i ? 'high' : 'low', rows, aiSignature('sensors', connections));
    });
    const light = on => [createBlock('set_on', {cid: 'led', params: {on}})];
    const program = [Object.assign(createBlock('if_then', {params: {sensor: 'aiAnswer', op: 'is', value: 'high'}}), {
        children: light(true),
        elseChildren: light(false)
    })];
    console.log(JSON.stringify({
        problem: aiProblem(ai, connections),
        code: generatePython(connections, program, {ai}),
        model: Buffer.from(aiModelBytes(ai)).toString('base64')
    }));
} else {
    console.log(JSON.stringify({code: generatePythonRecorder('sensors', connections)}));
}
