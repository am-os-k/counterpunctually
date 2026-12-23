// The lists of exercises, used in the menu under the title and on the course page.

import { el, link, fill, store, addressOf, lessonAddress } from './page.js';

function entry(e, text, { ui, chosen }) {
  const passed = store.get('passed', []).includes(e.id);
  const node = link(addressOf(e), '', text, passed ? el('span', 'good', ' ✓') : null);
  if (e === chosen) node.setAttribute('aria-current', 'page');
  if (passed) node.title = ui.done;
  return node;
}

// One row for each lesson: its name leads to the text, the numbers to the exercises.
export function lessonRows(all) {
  const { lessons, course, melodies } = all;
  return course.flatMap((part) => part.lessons ?? []).map((lesson) => el('div', 'drill-row',
    link(lessonAddress(lesson), 'lesson-name', lessons.lessons[lesson.id].title),
    el('div', '', ...lesson.exercises.map((id, i) => entry(melodies.find((e) => e.id === id), i + 1, all)))));
}

// One row for each mode: its name, then above and below. Under it the drills, by number.
export function species1Rows(all) {
  const { ui, speciesExercises, drills } = all;
  const modes = [...new Set(speciesExercises.map((e) => e.final))].map((final) => el('div', 'mode-row', el('span', '', ui.modeNames[final]),
    ...speciesExercises.filter((e) => e.final === final).map((e) => entry(e, ui.positions[e.position], all))));
  const groups = Object.keys(ui.drillGroups).map((group) => el('div', 'drill-row', el('span', '', ui.drillGroups[group]),
    el('div', '', ...drills.filter((e) => e.group === group).map((e) => entry(e, drills.indexOf(e) + 1, all)))));
  return [el('p', 'soft', ui.species1), ...modes, el('p', 'soft', ui.drills), ...groups];
}
