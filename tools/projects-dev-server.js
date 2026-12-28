/**
 * /api/projects on the local dev server only, with the same code as the live website (lib/projects) and one account.
 * The projects are in .dev-data (git ignores it): open Studio in a second browser and it is like another computer.
 */
const path = require('path');

const {isLocal} = require('./wish-dev-server');

const FOLDER = path.resolve(__dirname, '../.dev-data/projects');

const addProjectRoutes = app => {
    // An ES module, like everything of the live server.
    const ready = import('../lib/projects/handler.mjs').then(({createProjectsHandler}) => createProjectsHandler({
        userOf: () => ({sub: 'local', email: 'local'}),
        folderOf: () => FOLDER
    }));
    app.use('/api/projects', async (req, res) => {
        if (!isLocal(req)) {
            res.statusCode = 403;
            res.end();
            return;
        }
        try {
            await (await ready)(req, res);
        } catch (err) {
            // eslint-disable-next-line no-console
            console.error('[projects]', err);
            res.statusCode = 500;
            res.end();
        }
    });
};

module.exports = {addProjectRoutes};
