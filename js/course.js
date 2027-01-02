// The first page: a Continue button, and the whole course in parts that open and close, with what you have done.

import { $, store, el, link, addressOf, pageAddress, loadHtml, startPage } from './page.js';
import { works } from './works.js';
import { CHANNEL, COMPOSE } from './build.js';
import { compositions } from './composition.js';
import { ui, lessons, subjects, path, pathOf, inOrder, byId, isDone, isStepDone, titleOf, stepOf, counted, isFinished, finishedSubjects, REVIEW_NEEDS, t } from './content.js';

const BETA = 'beta/'; // beside the main site, see tools/build.mjs

await startPage(ui);
document.title = `${ui.appName}: ${ui.subtitle}`;

// Continue with the first item after the last one you opened that isn't done yet, on the main path or in a side branch.
const last = byId(store.get('last', ''));
// The main site and its beta share progress, so what you opened last can be something that isn't here.
const known = inOrder.includes(last);
const started = known || path.some(isDone);
const way = known ? pathOf(stepOf(last).subject.branch) : path;
const onPath = way.includes(last) ? last : known ? stepOf(last).items[0] : path[0];
const isOpen = (e) => !e.groups && !isDone(e); // the page for further practice is never "done"
const next = started ? way.slice(way.indexOf(onPath)).find(isOpen) ?? path.find(isOpen) ?? last : path[0];

const welcome = await loadHtml('welcome');
const begin = link(addressOf(next), 'button main', started ? ui.continue : ui.start);
const where = el('span', 'soft', started ? t('youAreHere', { subject: stepOf(next).subject.title, step: stepOf(next).title, item: titleOf(next) }) : '');
const intro = el('div', 'welcome', ...welcome.childNodes,
  el('p', '', link(pageAddress('about'), '', ui.about), ...(COMPOSE ? [' · ', link(pageAddress('compose'), '', ui.compose)] : []),
    ...(works().length || (COMPOSE && compositions().length) ? [' · ', link(pageAddress('your-work'), '', ui.yourWork)] : [])),
  el('p', 'where', begin, where),
  CHANNEL === 'beta' ? el('p', 'soft', ui.betaNote + ' ', link('/', '', ui.toMainSite)) : '',
  finishedSubjects().length < REVIEW_NEEDS ? '' : el('p', 'where', link(pageAddress('review'), 'button', ui.review), el('span', 'soft', ui.reviewAbout)));

function stepRow(step, i) {
  const items = step.page ? step.groups.flatMap((g) => g.items) : step.items;
  const count = items.filter(isDone).length;
  const done = isStepDone(step);
  return link(addressOf(step.items.find((e) => !isDone(e)) ?? step.items[0]), 'step' + (done ? ' done' : ''),
    el('span', 'number', done ? '✓' : i + 1),
    el('span', '', el('strong', '', step.title), el('span', 'soft', step.about)),
    el('span', 'soft count', count && !done ? t('countDone', { count, all: items.length }) : ''));
}

// How far you are: in words, and as a line that fills up.
function progress(count, all, text) {
  const fill = el('span', '');
  fill.style.width = `${(100 * count) / all}%`;
  const meter = el('span', 'meter', fill);
  meter.setAttribute('aria-hidden', 'true');
  return el('span', 'progress' + (count === all ? ' done' : ''), el('span', '', (count === all ? '✓ ' : '') + t(text, { count, all })), meter);
}
const stepsProgress = (subject) => (subject.unfinished ? el('span', 'progress', ui.ideasOnly)
  : progress(counted(subject).filter(isStepDone).length, counted(subject).length, 'stepsDone'));

// A heading that opens and closes what is under it.
function fold(className, id, head, ...body) {
  const node = el('details', className, el('summary', '', ...head), ...body);
  node.id = id;
  return node;
}
// Each species has its number. The cantus firmus comes before the first.
const numberOf = (subject) => (subject.part === 'two' ? el('span', 'soft', `${subjects.filter((s) => s.part === 'two').indexOf(subject) + 1} `) : '');
const aboutOf = (subject) => subject.about + (subject.unfinished ? ' ' + ui.firstVersion : '');
const later = (subject) => el('p', 'later', el('strong', '', subject.title), el('span', 'soft', ` ${subject.about} ${ui.comingLater}.`));

const subjectRow = (subject) => (subject.steps.length
  ? fold('subject', subject.id, [el('span', '', el('strong', '', numberOf(subject), subject.title), el('span', 'soft', aboutOf(subject))), stepsProgress(subject)],
    ...subject.steps.map(stepRow))
  : later(subject));

function partCard(id, list) {
  const title = el('h2', '', ui.parts[id] ?? '');
  const open = list.filter((s) => s.steps.length);
  if (!open.length && list.some((s) => s.soon)) {
    // Only on the main site: the beta has it already.
    const node = el('section', 'card part soon', title, el('p', 'soft', ui.inTheMaking + ' ', link(`${BETA}#part-${id}`, '', ui.tryInBeta)));
    node.id = 'part-' + id;
    return node;
  }
  // A part with a single subject shows its steps at once.
  if (list.length === 1) {
    const [subject] = list;
    const steps = el('div', '', ...subject.steps.map(stepRow));
    steps.id = subject.id;
    return fold('card part', 'part-' + id, [el('span', '', title, el('span', 'soft', aboutOf(subject))), stepsProgress(subject)], steps);
  }
  const finishable = open.filter((s) => !s.unfinished);
  return fold('card part', 'part-' + id, [title, progress(finishable.filter(isFinished).length, finishable.length, 'subjectsFinished')], ...list.map(subjectRow));
}

const main = subjects.filter((s) => !s.branch);
const parts = [...new Set(main.map((s) => s.part).filter(Boolean))].map((id) => partCard(id, main.filter((s) => s.part === id)));
const branches = [...new Set(subjects.map((s) => s.branch).filter(Boolean))].map((id) => {
  const { title, about } = lessons.branches[id];
  const own = subjects.filter((s) => s.branch === id);
  const finished = own.filter((s) => s.steps.length && isFinished(s)).length;
  const card = fold('card part', 'part-' + id, [el('h2', '', ui.parts[id] ?? title), progress(finished, own.length, 'subjectsFinished')], ...own.map(subjectRow));
  const node = el('section', 'branch', el('h1', '', title), el('p', '', about), card);
  node.id = 'branch-' + id;
  return node;
});
$('#course').replaceChildren(intro, ...parts, ...main.filter((s) => !s.part).map(later), ...branches);

// Opens the way to a place on this page, such as "#species2", and goes there.
function reveal(place) {
  for (let node = place; node; node = node.parentElement) if (node.tagName === 'DETAILS') node.open = true;
}
function showHash() {
  const place = location.hash && document.getElementById(location.hash.slice(1));
  if (!place) return;
  reveal(place);
  place.scrollIntoView();
}
// The subject you are working on is open.
reveal(document.getElementById(stepOf(next).subject.id));
showHash();
addEventListener('hashchange', showHash);
