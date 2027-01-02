// The first page: a Continue button, and the whole course in parts that open and close, with what you have done.

import { $, store, el, link, addressOf, pageAddress, loadHtml, openDialog, startPage } from './page.js';
import { CHANNEL, COMPOSE } from './build.js';
import { deviceKind, standalone } from './install.js';
import { ui, lessons, subjects, path, pathOf, inOrder, byId, isDone, isStepDone, beginOf, stepOf, counted, isFinished, finishedSubjects, REVIEW_NEEDS, chosenPath, passOffer, wantsReal, setRealMusic, isSkipped, t } from './content.js';

const BETA = 'beta/'; // beside the main site, see tools/build.mjs

await startPage(ui);
document.title = `${ui.appName}: ${ui.subtitle}`;

// Continue with the first item after the last one you opened that isn't done yet, on the main path or in a side branch.
const last = byId(store.get('last', ''));
// The main site and its beta share progress, so what you opened last can be something that isn't here.
const known = inOrder.includes(last);
const started = known || inOrder.some(isDone);
const way = known ? pathOf(stepOf(last).subject.branch) : path;
const from = way.includes(last) ? last : way.find((e) => known && stepOf(e).subject === stepOf(last).subject) ?? way[0];
// The page for further practice is never "done", and what you skipped doesn't come back by itself.
const isOpen = (e) => !e.groups && !isDone(e) && !isSkipped(e);
const next = started ? way.slice(way.indexOf(from)).find(isOpen) ?? path.find(isOpen) ?? path[0] : path[0];

// How much you want to do. A choice counts at once; for someone new, "Start" keeps what is chosen.
function choice(withStart) {
  const chosen = chosenPath();
  const keep = (id, theory) => {
    store.set('path', id);
    store.set('knowsTheory', theory);
  };
  const box = el('input');
  box.type = 'checkbox';
  box.checked = store.get('knowsTheory', false);
  box.onchange = () => { keep(chosenPath(), box.checked); location.reload(); };
  const theory = el('label', 'theory', box, ' ' + ui.knowsTheory);
  theory.hidden = chosen === 'read';
  const options = ['short', 'full', 'read'].map((id) => {
    const [title, about] = ui.paths[id];
    const button = el('button', 'choice', el('strong', '', title), el('span', 'soft', about));
    button.setAttribute('aria-pressed', id === chosen);
    button.onclick = () => { keep(id, box.checked); location.reload(); };
    return button;
  });
  // Real music: once you have been asked, you can turn it on and off here.
  const real = el('input');
  real.type = 'checkbox';
  real.checked = wantsReal() === true;
  real.onchange = () => { setRealMusic(real.checked); location.reload(); };
  const music = el('label', 'theory', real, ' ' + ui.realMusic);
  music.hidden = chosen === 'full' || wantsReal() === null;
  let start = '';
  if (withStart) {
    start = el('button', 'main start', ui.start);
    start.onclick = () => { keep(chosenPath(), box.checked); location.assign(addressOf(path[0])); };
  }
  return el('section', 'card part choose', el('h2', '', withStart ? ui.startQuestion : ui.pathQuestion), ...options, theory, music,
    ...(withStart ? [el('p', 'soft', ui.startNote), el('p', 'begin', start, link(pageAddress('about'), '', ui.about))] : [el('p', 'soft', ui.pathNote)]));
}

const welcome = await loadHtml('welcome');
// Your own writing, and on a phone how to keep the course at hand.
const mine = el('p', 'reasons mine', ...(COMPOSE ? [link(pageAddress('compose'), 'button', ui.compose)] : []), link(pageAddress('your-work'), 'button', ui.yourWork));
// On a phone a line about installing stands at the top, until you close it. It is about this device, so it isn't synced.
const closed = () => { try { return localStorage.getItem('install.closed'); } catch { return null; } };
const install = [];
if (!standalone() && !closed() && ['iphone', 'android'].includes(deviceKind().system)) {
  const close = el('button', 'quiet', '×');
  close.setAttribute('aria-label', ui.close);
  const line = el('p', 'install-line', link(pageAddress('install'), '', ui.installLine), close);
  close.onclick = () => { try { localStorage.setItem('install.closed', '1'); } catch { /* not saved */ } line.remove(); };
  install.push(line);
}
const beta = CHANNEL === 'beta' ? el('p', 'soft', ui.betaNote + ' ', link('/', '', ui.toMainSite)) : '';
const review = finishedSubjects().length < REVIEW_NEEDS ? '' : el('p', 'where', link(pageAddress('review'), 'button', ui.review), el('span', 'soft', ui.reviewAbout));

function stepRow(step, i) {
  const items = step.page ? step.groups.flatMap((g) => g.items) : step.items.length ? step.items : step.all;
  const count = items.filter(isDone).length;
  const done = isStepDone(step);
  // A step that isn't on your path has no number, but you can always go there.
  return link(addressOf(beginOf(step)), 'step' + (done ? ' done' : ''),
    el('span', 'number', done ? '✓' : step.items.length ? i + 1 : '·'),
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
function stepRows(subject) {
  let number = 0;
  // Off the full path you see what is on yours, and nothing else.
  const shown = (step) => chosenPath() === 'full' || (!step.page && step.items.length > 0);
  return subject.steps.map((step) => (shown(step) ? stepRow(step, step.items.length ? number++ : number) : ''));
}
// A finished subject offers another pass.
const again = (subject) => {
  const offer = isFinished(subject) && !subject.unfinished ? passOffer([subject], 'button') : [];
  return offer.length ? [el('div', 'onward', ...offer)] : [];
};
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
    ...stepRows(subject), ...again(subject))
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
    const steps = el('div', '', ...stepRows(subject), ...again(subject));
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
const everything = [...parts, ...main.filter((s) => !s.part).map(later), ...branches];
const subject = stepOf(next).subject;
// The whole main path is done.
const finished = main.filter((s) => counted(s).length && !s.unfinished).every(isFinished);

// How many voices sound here, where the title of the subject doesn't say.
const withVoices = (s) => [s.title, ui.voicesIn[s.id] ?? ui.voicesIn[s.part]].filter(Boolean).join(', ');

// Where you are, with one button.
function now() {
  const step = stepOf(next), here = subject.steps.filter((s) => s.items.length && !s.page && (s.id !== 'real' || wantsReal() === true));
  const done = step.items.filter(isDone).length;
  return el('section', 'card part now',
    el('p', 'soft', here.includes(step) ? t('stepOfAll', { subject: withVoices(subject), number: here.indexOf(step) + 1, all: here.length }) : withVoices(subject)),
    el('h2', '', step.title),
    done && done < step.items.length ? el('p', 'soft', t('countDone', { count: done, all: step.items.length })) : '',
    el('p', '', link(addressOf(next), 'button main', ui.continue)));
}
// All the steps of this subject that are on your way, and what comes after.
function section() {
  const rows = stepRows(subject);
  const onWay = subject.steps.flatMap((step, i) => (step.items.length && !step.page ? [[step, rows[i]]] : []));
  for (const [step, node] of onWay) {
    if (step === stepOf(next)) node.setAttribute('aria-current', 'step');
    else if (isStepDone(step)) node.classList.add('brief'); // a tick and the name are enough
  }
  const after = path.map((e) => stepOf(e).subject).find((s) => main.indexOf(s) > main.indexOf(subject));
  return el('section', 'card part section',
    el('h2', '', numberOf(subject), withVoices(subject)),
    ...onWay.map(([, node]) => node),
    after ? el('p', 'soft', t('afterThis', { title: after.title })) : '');
}

if (!started) {
  $('#course').replaceChildren(...install, el('div', 'welcome', ...welcome.childNodes, beta), choice(true),
    fold('all-sections', 'all-sections', [el('strong', '', ui.allSections)], ...everything));
} else {
  const change = el('button', 'quiet', ui.pathChange);
  const chooser = choice(false);
  chooser.hidden = true;
  change.onclick = () => { chooser.hidden = !chooser.hidden; };
  const end = finished ? el('section', 'card part now', el('h2', '', t('pathDone', { path: ui.paths[chosenPath()][0] })), ...endOffer()) : null;
  const add = el('button', 'quiet', ui.addRealMusic);
  add.onclick = () => { setRealMusic(true); location.reload(); };
  $('#course').replaceChildren(
    ...install,
    el('p', 'path-now soft', t('pathNow', { path: ui.paths[chosenPath()][0] }), ' · ', change, ...(wantsReal() === false ? [' · ', add] : [])),
    chooser,
    end ?? now(),
    ...(end || subject.unfinished ? [] : [section()]),
    mine,
    review,
    fold('all-sections', 'all-sections', [el('strong', '', ui.allSections)], ...everything),
    el('div', 'welcome', beta));
}

// At the end of a path: after the short one the full one, and after that a pass across all sections.
function endOffer() {
  if (chosenPath() === 'full') return [el('div', 'onward', ...passOffer(main.filter((s) => s.steps.length && !s.unfinished), 'button main'))];
  const full = el('button', 'main', ui.doFull);
  full.onclick = () => { store.set('path', 'full'); location.reload(); };
  return [el('p', '', ui.pathDoneFull), full];
}
// Asked once, in a window of its own.
if (finished && !store.get('offered.' + chosenPath())) {
  store.set('offered.' + chosenPath(), true);
  openDialog(el('h2', '', t('pathDone', { path: ui.paths[chosenPath()][0] })), ...endOffer());
}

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
// In "All sections", the subject you are working on is open.
for (let node = document.getElementById(subject.id); node && node.id !== 'all-sections'; node = node.parentElement) if (node.tagName === 'DETAILS') node.open = true;
showHash();
addEventListener('hashchange', showHash);
