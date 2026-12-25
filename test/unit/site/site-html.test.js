// In a process of its own, as the build does it: jest loads modules in another way than Node.
const {execFileSync} = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const ask = code => JSON.parse(execFileSync(process.execPath, ['-e', code], {
    cwd: ROOT,
    env: Object.assign({}, process.env, {NODE_ENV: 'production'}),
    stdio: ['ignore', 'pipe', 'ignore']
}).toString());

test('the live pages come with their text and styles in them', () => {
    const {facts, home, faq} = ask(`
        const {pageHtml, siteFacts} = require('./tools/site-html');
        console.log(JSON.stringify({facts: siteFacts(), home: pageHtml('landing/app.jsx'),
            faq: pageHtml('info/app.jsx', {page: 'faq'})}));`);
    expect(facts.pages.map(page => page.id)).toEqual(expect.arrayContaining(['start', 'faq', 'contact']));
    expect(home.html).toContain('What do you want to make?');
    expect(home.css).toContain('--tb-purple');
    expect(home.css).toContain('.tb-hero');
    expect(faq.html).toContain('Why do I sign in with Google?');
    expect(faq.css).toContain('.info-question');
    // Whether to ask is decided in the visitor's browser.
    expect(home.html).not.toContain('Microsoft Clarity');
});
