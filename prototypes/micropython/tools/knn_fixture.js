/* eslint-disable no-console */
// Writes tests/fixtures/knn_cases.json: an Edge AI with examples, the /ai_model.bin Studio makes
// for it, questions, and the answers the browser gives (knn.js). jest checks that Studio still
// makes the same file and answers; pytest checks that tbai.py on the board gives the same answers.
// Usage (repo root): node prototypes/micropython/tools/knn_fixture.js
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = path.join(ROOT, 'src');

const compile = require.extensions['.js'];
require.extensions['.js'] = (module, filename) => {
    if (!filename.startsWith(SRC)) {
        return compile(module, filename);
    }
    const {code} = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
        filename,
        babelrc: false,
        configFile: false,
        presets: [['@babel/preset-env', {targets: {node: 'current'}, modules: 'commonjs'}]]
    });
    module._compile(code, filename);
};

const {aiModelBytes} = require(path.join(SRC, 'beginner-studio', 'domain', 'ai', 'aiPython.js'));
const {trainModel, classify} = require(path.join(SRC, 'beginner-studio', 'domain', 'ai', 'knn.js'));

// Deterministic "random" numbers, so the fixture never changes by itself.
let seed = 12345;
const rand = () => {
    seed = ((seed * 1103515245) + 12345) % 2147483648;
    return seed / 2147483648;
};
const round = x => Math.round(x * 10000) / 10000;

const F = 6;
const centres = [
    [0.1, 0.9, -0.3, 1.2, 40, 5],
    [0.8, 0.2, 0.4, -0.6, 10, 30],
    [-0.5, -0.5, 1.0, 0.0, 25, 60]
];
const things = [{id: 't1', name: 'Wave'}, {id: 't2', name: 'Circle'}, {id: 't3', name: 'Shake'}];
const samples = [];
centres.forEach((c, t) => {
    for (let take = 0; take < 2; take++) {
        for (let n = 0; n < 6; n++) {
            samples.push({
                thing: things[t].id,
                take: `${things[t].id}-${take}`,
                f: c.map((v, i) => round(v + ((rand() - 0.5) * (i >= 4 ? 4 : 0.3))))
            });
        }
    }
});
const ai = {kind: 'motion', things, samples, sig: 'fixture'};

const model = trainModel(ai);
const queries = [];
centres.forEach(c => {
    queries.push(c.map(v => round(v + 0.01)));
    queries.push(c.map((v, i) => round(v + (i % 2 ? 0.05 : -0.05))));
});
// Far from everything: Not sure.
queries.push([5, -5, 5, -5, 300, -300]);
queries.push([-3, 3, -3, 3, -100, 200]);
const expected = queries.map(q => {
    const r = classify(model, q);
    return r.unsure ? 9 : things.indexOf(r.thing) + 1;
});

const out = {
    note: 'Made by prototypes/micropython/tools/knn_fixture.js. Do not edit by hand.',
    features: F,
    ai,
    model_hex: Buffer.from(aiModelBytes(ai)).toString('hex'),
    queries,
    expected
};
const file = path.join(__dirname, '..', 'tests', 'fixtures', 'knn_cases.json');
fs.mkdirSync(path.dirname(file), {recursive: true});
fs.writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${path.relative(ROOT, file)}: ${samples.length} examples, answers ${expected.join(',')}`);
