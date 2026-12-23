// The lists of exercises, used in the menu under the title and on the course page.

import { el, link, store, addressOf, lessonAddress } from './page.js';
import { ui, allLessons, speciesExercises, drills, bellermann, byId } from './content.js';

function entry(e, text, chosen) {
  const passed = store.get('passed', []).includes(e.id);
  const node = link(addressOf(e), '', text, passed ? el('span', 'good', ' ✓') : null);
  if (e === chosen) node.setAttribute('aria-current', 'page');
  if (passed) node.title = ui.done;
  return node;
}

// One row for each lesson: its name leads to the text, the numbers to the exercises.
export function lessonRows(partId, chosen) {
  return allLessons.filter((lesson) => lesson.part.id === partId).map((lesson) => el('div', 'drill-row',
    link(lessonAddress(lesson), 'lesson-name', lesson.title),
    el('div', '', ...lesson.exercises.map((id, i) => entry(byId(id), i + 1, chosen)))));
}

// One row for each mode: its name, then above and below. Between them the drills, by number.
export function species1Rows(chosen) {
  const modes = (list) => [...new Set(list.map((e) => e.final))].map((final) => el('div', 'mode-row', el('span', '', ui.modeNames[final]),
    ...list.filter((e) => e.final === final).map((e) => entry(e, ui.positions[e.position], chosen))));
  const groups = Object.keys(ui.drillGroups).map((group) => el('div', 'drill-row', el('span', '', ui.drillGroups[group]),
    el('div', '', ...drills.filter((e) => e.group === group).map((e) => entry(e, drills.indexOf(e) + 1, chosen)))));
  return [
    el('p', 'soft', ui.species1), ...modes(speciesExercises),
    el('p', 'soft', ui.drills), ...groups,
    el('p', 'soft', ui.bellermann), ...modes(bellermann),
  ];
}

export const rowsFor = (part, chosen) => (part.lessons ? lessonRows(part.id, chosen) : part.species1 ? species1Rows(chosen) : null);
