/**
 * The part of www.tinkerbit.io that is not files: sign-in, projects, the waitlist, the AI and who may open which page.
 * nginx sends the files (deploy/nginx-site.conf) and asks this service about everything else. For a
 * page the answer is "X-Accel-Redirect": nginx then sends that file.
 */
import http from 'node:http';

import authCallback from '../../../api/auth/callback.mjs';
import authGoogle from '../../../api/auth/google.mjs';
import authLogout from '../../../api/auth/logout.mjs';
import authMe from '../../../api/auth/me.mjs';
import projects from '../../../api/projects.mjs';
import waitlist from '../../../api/waitlist.mjs';
import waitlistExport from '../../../api/waitlist-export.mjs';
import wish from '../../../api/wish.mjs';
import middleware, {config as guard} from '../../../middleware.js';

const API = {
    '/api/auth/google': authGoogle,
    '/api/auth/callback': authCallback,
    '/api/auth/logout': authLogout,
    '/api/auth/me': authMe,
    '/api/projects': projects,
    '/api/waitlist': waitlist,
    '/api/waitlist-export': waitlistExport,
    '/api/wish': wish
};

// Address -> file in the build. Only these addresses are pages; anything else is a 404.
const PAGES = new Map([['/', 'index.html'], ['/index.html', 'index.html'], ['/iot.html', 'iot.html']]);
// terms and shipping are 404s until the build has them: src/site/info/pages.js
['login', 'choose', 'beginner', 'privacy', 'start', 'faq', 'contact', 'terms', 'shipping', 'ide'].forEach(name => {
    [`/${name}`, `/${name}/`, `/${name}.html`].forEach(address => PAGES.set(address, `${name}.html`));
});
['blocks-only', 'compatibility-testing', 'player'].forEach(name => PAGES.set(`/${name}.html`, `${name}.html`));

// Other sites may not show these in a frame. nginx adds the headers in its /_app/ location.
const NO_FRAME = new Set(['login.html', 'choose.html', 'beginner.html', 'ide.html', 'iot.html']);

const pageFor = pathname => (/^\/iot(\/|$)/.test(pathname) ? 'iot.html' : PAGES.get(pathname));

// middleware.js lists the addresses it decides about: exact ones, and "/iot/:path*".
const REST = '/:path*';
const isGuarded = pathname => guard.matcher.some(rule => {
    if (!rule.endsWith(REST)) return pathname === rule;
    const base = rule.slice(0, -REST.length);
    return pathname === base || pathname.startsWith(`${base}/`);
});

const queryOf = search => {
    const query = {};
    for (const [key, value] of new URLSearchParams(search)) {
        query[key] = key in query ? [].concat(query[key], value) : value;
    }
    return query;
};

const send = (res, status, text, headers = {}) => {
    res.writeHead(status, Object.assign({'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}, headers));
    res.end(text);
};

const handle = async (req, res, siteUrl) => {
    // Not new URL(req.url): "//other.site/x" would become another site's address.
    const cut = req.url.indexOf('?');
    const search = cut < 0 ? '' : req.url.slice(cut);
    let pathname;
    try {
        pathname = decodeURIComponent(cut < 0 ? req.url : req.url.slice(0, cut));
    } catch (err) {
        send(res, 400, 'Bad request');
        return;
    }

    if (pathname === '/healthz') {
        send(res, 200, 'ok');
        return;
    }
    if (Object.hasOwn(API, pathname)) {
        req.query = queryOf(search);
        await API[pathname](req, res);
        return;
    }

    const file = pageFor(pathname);
    if (!file) {
        send(res, 404, 'Not found');
        return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        send(res, 405, 'Method not allowed', {Allow: 'GET, HEAD'});
        return;
    }
    if (isGuarded(pathname)) {
        const url = new URL(siteUrl);
        url.pathname = pathname;
        url.search = search;
        const answer = await middleware({url: url.href, headers: new Headers({cookie: req.headers.cookie || ''})});
        if (answer) {
            res.writeHead(answer.status, {'Location': answer.headers.get('location'), 'Cache-Control': 'no-store'});
            res.end();
            return;
        }
    }
    res.writeHead(200, {
        'X-Accel-Redirect': `/${NO_FRAME.has(file) ? '_app' : '_page'}/${file}`,
        // Checked again on every visit, so an update shows at once.
        'Cache-Control': file === 'iot.html' ? 'no-cache' : 'public, max-age=0, must-revalidate'
    });
    res.end();
};

export const createServer = ({siteUrl = process.env.AUTH_BASE_URL || 'http://127.0.0.1:20115'} = {}) =>
    http.createServer((req, res) => {
        handle(req, res, siteUrl).catch(err => {
            console.error(JSON.stringify({event: 'request_failed', path: String(req.url).split('?')[0], error: String(err && err.message)}));
            if (res.headersSent) res.destroy();
            else send(res, 500, 'Something went wrong');
        });
    });
