// The first page: the whole path, with ticks for what you have done.

import { $, load, store, el, link, fill, addressOf, lessonAddress, startPage } from './page.js';
import { lessonRows, species1Rows } from './lists.js';

const [ui, lessons, course, speciesExercises, drills, tunes] = await Promise.all([
  load('content/en/ui.json'),
  load('content/en/lessons.json'),
  load('content/course.json'),
  load('content/exercises/species1-fux.json'),
  load('content/exercises/species1-drills.json'),
  load('content/exercises/melody.json'),
]);
const melodies = tunes.exercises;
await startPage(ui);
document.title = ui.appName;

// Continue with the first exercise after the last one you opened that isn't done yet.
function whereNext() {
  const inOrder = [...melodies, ...speciesExercises, ...drills];
  const passed = store.get('passed', []);
  const last = inOrder.findIndex((e) => e.id === store.get('last', ''));
  if (last < 0) return link(lessonAddress(course[0].lessons[0]), 'button main', ui.start);
  const next = inOrder.slice(last).find((e) => !passed.includes(e.id)) ?? inOrder[last];
  return link(addressOf(next), 'button main', ui.continue);
}

const all = { ui, lessons, course, melodies, speciesExercises, drills };
const parts = course.map((part, i) => {
  const { title, about } = lessons.parts[part.id];
  const rows = part.lessons ? lessonRows(all) : part.species1 ? species1Rows(all) : null;
  return el('section', rows ? 'card part' : 'part later',
    el('h2', '', el('span', 'soft', fill(ui.part, { number: i + 1 }) + ' '), title),
    el('p', 'soft', about + (rows ? '' : ' ' + ui.comingLater + '.')),
    ...(rows ?? []));
});
$('#course').replaceChildren(el('div', 'intro', el('h1', '', ui.pathTitle), whereNext()), ...parts);
