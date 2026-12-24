import {MODULES} from './modules';
import {boardHasPart} from './ports';
import {TEMPLATES, quickStartTemplates} from './templates';

/** What a student can make with the parts in the box. */

// These are inside the board, not in the box.
const INSIDE = {ble: true, cloud: true};

/** The parts a kit can hold, in the order of the part list. */
const BOX_PARTS = MODULES.filter(m => boardHasPart(m) && !INSIDE[m.id]);

/** The parts a ready-made project needs from the box. */
const partsFor = tpl => (tpl.connections || []).map(c => c.moduleId)
    .filter((id, i, all) => !INSIDE[id] && all.indexOf(id) === i);

const LEVELS = {Beginner: 0, Medium: 1, Advanced: 2};
const levelOf = tpl => (LEVELS[tpl.difficulty] || 0) + (tpl.cloud ? 1 : 0) + (tpl.ai ? 1 : 0);

/** The ready-made projects that need nothing but these parts: easy ones first, then those that use more of them. */
const makeable = box => TEMPLATES.filter(tpl => {
    const need = partsFor(tpl);
    return need.length > 0 && need.every(id => box.indexOf(id) !== -1);
}).map((tpl, i) => ({tpl, i}))
    .sort((a, b) => (levelOf(a.tpl) - levelOf(b.tpl)) || (partsFor(b.tpl).length - partsFor(a.tpl).length) || (a.i - b.i))
    .map(entry => entry.tpl);

export {BOX_PARTS, makeable, partsFor, quickStartTemplates};
