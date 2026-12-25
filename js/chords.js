// The rules of note against note, for three voices (trio.js) or four (quartet.js). The other species are built on them.
// Both have the same kinds of marks under their own names: trioFourth and quartetFourth, trioClose and quartetClose.

import * as trio from './trio.js';
import * as quartet from './quartet.js';

const rulesFor = (ex) => (ex.names === trio.FOUR ? quartet : trio);
export const barMarks = (ex, ...more) => rulesFor(ex).barMarks(ex, ...more);
export const moveMarks = (ex, ...more) => rulesFor(ex).moveMarks(ex, ...more);
export const lineMarks = (ex, line) => rulesFor(ex).lineMarks(ex, line);

export const isAbout = (m, ...kinds) => kinds.includes(m.id.replace(/^(trio|quartet)(?=[A-Z])/, ''));
export const isClash = (m) => isAbout(m, 'Fourth', 'Dissonance', 'Clash');
// Only a fourth above the lowest voice, and nothing worse.
export const onlyFourth = (marks) => marks.length > 0 && marks.every((m) => isAbout(m, 'Fourth'));
export const LOWEST = (ex) => ex.names.length - 1;
// The other voices, with their number.
export const others = (ex) => ex.names.map((_, v) => v).filter((v) => v !== ex.moving);
