/** /api/projects: see lib/projects/handler.mjs. They are kept next to the waitlist, in the service's own folder. */
import {join} from 'node:path';

import {readSessionFromRequest} from '../lib/auth/session.mjs';
import {createProjectsHandler} from '../lib/projects/handler.mjs';

export default createProjectsHandler({
    userOf: readSessionFromRequest,
    folderOf: () => process.env.PROJECTS_DIR || (process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, 'projects') : '')
});
