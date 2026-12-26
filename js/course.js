// The first page: what the course is about, and the whole path with ticks for what you have done.

import { $, store, el, link, addressOf, loadHtml, startPage } from './page.js';
import { ui, lessons, subjects, path, pathOf, inOrder, byId, isDone, isStepDone, titleOf, stepOf, t } from './content.js';

await startPage(ui);
document.title = `${ui.appName}: ${ui.subtitle}`;

// Continue with the first item after the last one you opened that isn't done yet, on the main path or in a side branch.
const last = byId(store.get('last', ''));
const started = inOrder.includes(last);
const way = started ? pathOf(stepOf(last).subject.branch) : path;
const onPath = way.includes(last) ? last : started ? stepOf(last).items[0] : path[0];
const isOpen = (e) => !e.groups && !isDone(e); // the page for further practice is never "done"
const next = started ? way.slice(way.indexOf(onPath)).find(isOpen) ?? path.find(isOpen) ?? last : path[0];

const about = await loadHtml('welcome');
const begin = link(addressOf(next), 'button main', started ? ui.continue : ui.start);
const intro = started
  ? el('div', 'welcome', el('p', 'where', begin, el('span', 'soft', t('youAreHere', { subject: stepOf(next).subject.title, step: stepOf(next).title, item: titleOf(next) }))),
    el('details', '', el('summary', '', ui.about), ...about.childNodes))
  : el('div', 'welcome', ...about.childNodes, el('p', '', begin));

function stepRow(step, i) {
  const items = step.page ? step.groups.flatMap((g) => g.items) : step.items;
  const count = items.filter(isDone).length;
  const done = isStepDone(step);
  const node = link(addressOf(step.items.find((e) => !isDone(e)) ?? step.items[0]), 'step' + (done ? ' done' : ''),
    el('span', 'number', done ? '✓' : i + 1),
    el('span', '', el('strong', '', step.title), el('span', 'soft', step.about)),
    el('span', 'soft count', count && !done ? t('countDone', { count, all: items.length }) : ''));
  return node;
}

const card = (subject, i) => {
  // The cantus firmus is 0, so each species has its own number. Subjects in a side branch have none.
  const heading = el('h2', '', subject.branch ? '' : el('span', 'soft', `${i} `), subject.title);
  const node = subject.steps.length
    ? el('section', 'card part', heading, el('p', 'soft', subject.about + (subject.unfinished ? ' ' + ui.firstVersion : '')), ...subject.steps.map(stepRow))
    : el('section', 'part later', heading, el('p', 'soft', subject.about + ' ' + ui.comingLater + '.'));
  node.id = subject.id;
  return node;
};
const branches = [...new Set(subjects.map((s) => s.branch).filter(Boolean))].map((id) => {
  const { title, about } = lessons.branches[id];
  const node = el('section', 'branch', el('h1', '', title), el('p', '', about), ...subjects.filter((s) => s.branch === id).map(card));
  node.id = 'branch-' + id;
  return node;
});
$('#course').replaceChildren(intro, ...subjects.filter((s) => !s.branch).map(card), ...branches);
if (location.hash) $(location.hash)?.scrollIntoView();
