import {cleanAi} from './ai/aiState';
import {templateById} from './templates';

const plugs = connections => connections.map(c => [c.id, c.moduleId, c.portId]);
const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Is it a ready-made project just as it comes? Then there is nothing of the student's in it. */
const isUntouched = project => {
    const tpl = project.activeTemplateId && !project.cloud ? templateById(project.activeTemplateId) : null;
    return Boolean(tpl) && project.projectName.replace(/ \d+$/, '') === tpl.name.replace(/ \d+$/, '') &&
        alike(plugs(project.connections), plugs(tpl.connections)) && alike(project.program, tpl.program) &&
        alike(project.ai, cleanAi(tpl.ai));
};

export default isUntouched;
