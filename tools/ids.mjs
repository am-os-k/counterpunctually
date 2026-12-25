// Adds the ids of new pages and exercises to content/ids.json. Run it after adding any:
//
//     node tools/ids.mjs
//
// People's progress is saved under these ids, so an id never changes and never disappears.

import { readFileSync, writeFileSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
globalThis.fetch = async (path) => new Response(readFileSync(file(path))); // reads the course the way a page does
const { inOrder } = await import('../js/content.js');
let known = [];
try { known = JSON.parse(readFileSync(file('content/ids.json'))); } catch { /* the first time */ }
const all = [...new Set([...known, ...inOrder.map((e) => e.id)])].sort();
writeFileSync(file('content/ids.json'), JSON.stringify(all, null, 1) + '\n');
console.log(`${all.length} ids, ${all.length - known.length} new`);
