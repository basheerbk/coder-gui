import fs from 'fs';
import path from 'path';
import React from 'react';
import ReactDOM from 'react-dom';
import {act} from 'react-dom/test-utils';

import {TEMPLATES} from '../../../src/beginner-studio/domain/templates';
import InfoApp, {VIEWS} from '../../../src/site/info/app.jsx';
import {PAGES, isReady, visiblePages} from '../../../src/site/info/pages';
import Landing from '../../../src/site/landing/app.jsx';
import {isFilled, kitsShip} from '../../../src/site/landing/site-config';
import Privacy from '../../../src/site/privacy/app.jsx';

const ROOT = path.resolve(__dirname, '../../..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const saved = process.env.NODE_ENV;

let root;
const show = app => {
    act(() => {
        ReactDOM.render(app, root);
    });
    return root;
};

beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(root);
    root.remove();
    process.env.NODE_ENV = saved;
});

describe('Text pages', () => {
    test('every page has a view, a heading and its address everywhere it is needed', () => {
        const server = read('services/site/src/server.mjs');
        const vercel = JSON.parse(read('vercel.json')).rewrites.map(rule => rule.source);
        expect(PAGES.map(page => page.id).sort()).toEqual(Object.keys(VIEWS).sort());
        PAGES.forEach(({id}) => {
            expect(show(<InfoApp page={id} />).querySelector('h1').textContent.length).toBeGreaterThan(5);
            expect(server).toContain(`'${id}'`);
            expect(vercel).toContain(`/${id}`);
        });
    });

    test('the live website never shows an open space', () => {
        process.env.NODE_ENV = 'production';
        const live = visiblePages();
        expect(live.map(page => page.id)).toEqual(expect.arrayContaining(['start', 'faq', 'contact']));
        live.forEach(page => {
            expect(isReady(page)).toBe(true);
            const html = show(<InfoApp page={page.id} />).innerHTML;
            expect(html).not.toContain('info-fill');
            expect(html).not.toContain('{{');
        });
        [<Landing key="l" />, <Privacy key="p" />].forEach(app => expect(show(app).innerHTML).not.toContain('{{'));
    });

    test('a page with open spaces is a marked draft here and has no link on the live website', () => {
        const drafts = PAGES.filter(page => !isReady(page));
        drafts.forEach(({id}) => {
            expect(show(<InfoApp page={id} />).textContent).toContain('Draft, not on the live website');
        });
        process.env.NODE_ENV = 'production';
        const links = Array.from(show(<Landing />).querySelectorAll('footer a')).map(link => link.getAttribute('href'));
        drafts.forEach(({id}) => expect(links).not.toContain(`/${id}`));
    });

    test('the sitemap lists exactly the pages of the live website', () => {
        process.env.NODE_ENV = 'production';
        const listed = read('src/site/public/sitemap.xml').match(/<loc>[^<]+/g).map(loc => loc.split('tinkerbit.io/')[1]);
        expect(listed.sort()).toEqual(['', 'privacy'].concat(visiblePages().map(page => page.id)).sort());
    });

    test('links between the pages lead somewhere', () => {
        const known = ['/', '/privacy', '/login', '/beginner'].concat(PAGES.map(page => `/${page.id}`));
        [<Landing key="l" />, <Privacy key="p" />].concat(PAGES.map(({id}) => (
            <InfoApp
                key={id}
                page={id}
            />
        ))).forEach(app => {
            Array.from(show(app).querySelectorAll('a[href^="/"]')).forEach(link => {
                const [address, hash] = link.getAttribute('href').split('#');
                expect(known).toContain(address);
                if (hash) {
                    const target = document.createElement('div');
                    ReactDOM.render(address === '/' ? <Landing /> : <Privacy />, target);
                    expect(target.querySelector(`#${hash}`)).not.toBe(null);
                    ReactDOM.unmountComponentAtNode(target);
                }
            });
        });
    });

    test('Getting started names projects that Studio has', () => {
        const names = TEMPLATES.map(template => template.name);
        ['LED Blink', 'Button Lamp', 'Phone Lamp'].forEach(name => {
            expect(names).toContain(name);
            expect(show(<InfoApp page="start" />).textContent).toContain(name);
        });
        // Step 1 says D1.
        const blink = TEMPLATES.find(template => template.name === 'LED Blink');
        expect(JSON.stringify(blink.connections)).toMatch(/D1/i);
    });
});

describe('Home page', () => {
    test('promises no date that nobody filled in, and nothing the AI cannot do', () => {
        const text = show(<Landing />).textContent;
        expect(text).toContain(kitsShip.toUpperCase());
        expect(text).not.toMatch(/clap|voice/i);
        expect(isFilled('{{SHIP_DATE}}')).toBe(false);
        expect(isFilled('March 2027')).toBe(true);
    });
});
