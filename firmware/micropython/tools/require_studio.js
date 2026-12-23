/* eslint-disable no-undef */
// Lets the tools in this folder require() Studio's ES modules in plain node. Node 18 (.nvmrc, and
// GitHub's test runs) cannot require them as they are; newer versions can, which hides mistakes.
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SRC = path.join(ROOT, 'src');
// Studio's jack map (domain/ports.js) takes the board drawing from module-test/.
const ES_MODULES = [SRC, path.join(ROOT, 'module-test')].map(dir => dir + path.sep);

const compile = require.extensions['.js'];
require.extensions['.js'] = (module, filename) => {
    if (!ES_MODULES.some(dir => filename.startsWith(dir))) {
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

module.exports = {ROOT, SRC};
