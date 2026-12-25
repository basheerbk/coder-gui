/* eslint-disable no-undef */
// The website's pages with their text already in them, so that search engines, link previews and people without
// JavaScript see more than an empty page. webpack.config.js puts the result into the .html files; in the browser
// React takes it over (src/site/mount.js). This loads the pages in plain Node: JSX and modules are translated on
// the way, and the styles are collected instead of loaded.
const fs = require('fs');
const path = require('path');

const babel = require('@babel/core');
const autoprefixer = require('autoprefixer');
const postcss = require('postcss');

const ROOT = path.resolve(__dirname, '..');
const OURS = ['src/site', 'src/lib'].map(dir => path.join(ROOT, dir) + path.sep);

let styles = null; // file -> css, while a page is being loaded

const translate = filename => babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename,
    babelrc: false,
    configFile: false,
    presets: [
        ['@babel/preset-env', {targets: {node: 'current'}, modules: 'commonjs'}],
        '@babel/preset-react'
    ]
}).code;

const withOurFiles = work => {
    const before = {'.js': require.extensions['.js'], '.jsx': require.extensions['.jsx'], '.css': require.extensions['.css']};
    const ours = filename => OURS.some(dir => filename.startsWith(dir));
    require.extensions['.js'] = (module, filename) => (ours(filename) ?
        module._compile(translate(filename), filename) : before['.js'](module, filename));
    require.extensions['.jsx'] = (module, filename) => module._compile(translate(filename), filename);
    require.extensions['.css'] = (module, filename) => {
        styles.set(filename, fs.readFileSync(filename, 'utf8'));
    };
    try {
        return work();
    } finally {
        Object.keys(before).forEach(ext => {
            if (before[ext]) {
                require.extensions[ext] = before[ext];
            } else {
                delete require.extensions[ext];
            }
        });
    }
};

const forget = () => Object.keys(require.cache)
    .filter(filename => OURS.some(dir => filename.startsWith(dir)))
    .forEach(filename => delete require.cache[filename]);

const load = file => require(path.join(ROOT, 'src/site', file));

// Our site styles are plain CSS; anything that needs more than this would look different here than in the page.
const small = () => Array.from(styles.entries()).map(([filename, css]) => {
    if (/@import|^\s*\$|url\(/m.test(css)) {
        throw new Error(`${filename}: @import, $variables and url() are not supported in the website's styles`);
    }
    return postcss([autoprefixer]).process(css, {from: filename}).css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .trim();
}).join('\n');

/**
 * One page as HTML, and the styles it needs before the script is there.
 * @param {string} file the page's component, from src/site.
 * @param {object=} props its props.
 * @returns {{html: string, css: string}} both parts.
 */
const pageHtml = (file, props) => {
    styles = new Map();
    forget();
    return withOurFiles(() => {
        const React = require('react');
        const {renderToString} = require('react-dom/server');
        const App = load(file).default;
        return {html: renderToString(React.createElement(App, props)), css: small()};
    });
};

/** What webpack.config.js needs to know: the text pages to build and the line about the kit date. */
const siteFacts = () => {
    styles = new Map();
    return withOurFiles(() => ({
        kitsShip: load('landing/site-config.js').kitsShip,
        pages: load('info/pages.js').visiblePages()
    }));
};

module.exports = {pageHtml, siteFacts};
