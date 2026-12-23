// The first page: the whole path, with ticks for what you have done.

import { $, store, el, link, addressOf, lessonAddress, startPage } from './page.js';
import { ui, lessons, course, allLessons, inOrder, t } from './content.js';
import { rowsFor } from './lists.js';

// Continue with the first exercise after the last one you opened that isn't done yet.
function whereNext() {
  const passed = store.get('passed', []);
  const last = inOrder.findIndex((e) => e.id === store.get('last', ''));
  if (last < 0) return link(lessonAddress(allLessons[0]), 'button main', ui.start);
  const next = inOrder.slice(last).find((e) => !passed.includes(e.id)) ?? inOrder[last];
  return link(addressOf(next), 'button main', ui.continue);
}

await startPage(ui);
document.title = ui.appName;
const parts = course.map((part, i) => {
  const { title, about } = lessons.parts[part.id];
  const rows = rowsFor(part);
  return el('section', rows ? 'card part' : 'part later',
    el('h2', '', el('span', 'soft', t('part', { number: i + 1 }) + ' '), title),
    el('p', 'soft', about + (rows ? '' : ' ' + ui.comingLater + '.')),
    ...(rows ?? []));
});
$('#course').replaceChildren(el('div', 'intro', el('h1', '', ui.pathTitle), whereNext()), ...parts);
