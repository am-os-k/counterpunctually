// Adds the ids of new pages and exercises to content/ids.json. Run it after adding any:
//
//     node tools/ids.mjs
//
// People's progress is saved under these ids, so an id never changes and never disappears.

import { readFileSync, writeFileSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
const course = JSON.parse(readFileSync(file('content/course.json')));
let known = [];
try { known = JSON.parse(readFileSync(file('content/ids.json'))); } catch { /* the first time */ }
const now = course.flatMap((subject) => subject.steps ?? []).flatMap((step) => [...(step.items ?? [step.page]), ...Object.values(step.groups ?? {}).flat()]);
const all = [...new Set([...known, ...now])].sort();
writeFileSync(file('content/ids.json'), JSON.stringify(all, null, 1) + '\n');
console.log(`${all.length} ids, ${all.length - known.length} new`);
