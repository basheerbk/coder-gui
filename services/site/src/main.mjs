import {createServer} from './server.mjs';
import {settingProblems} from './settings.mjs';

const problems = settingProblems();
// Sign-in answers "not configured yet" until they are filled in; the open pages work without them.
if (problems.length) console.error(JSON.stringify({event: 'settings_incomplete', problems}));

const server = createServer();
const port = Number(process.env.SITE_PORT || 20115);
server.listen(port, '127.0.0.1', () => console.log(JSON.stringify({event: 'started', port})));

const stop = () => {
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
