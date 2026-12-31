// "Your work": every melody and piece that you wrote yourself, to play, to go on with and to take along.

import { $, el, link, addressOf, giveFile, startPage } from './page.js';
import { ui, t, byId, titleOf, stepOf, melodies } from './content.js';
import { makeExample } from './example.js';
import { stopPlaying } from './player.js';
import { fileName, toMidi, toMusicXml } from './export.js';
import { quarters } from './sound.js';
import { settings } from './settings.js';
import { note } from './music.js';
import { makeMelody, check, ok } from './melody.js';
import { openPart } from './compose.js';
import { placesFor, voicesOf } from './practice.js';
import { pictureOf } from './work-picture.js';
import { works, saveWork, removeWork, isFinished, exercisesOf, takeEarlier } from './works.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

takeEarlier(melodies.filter((e) => e.blank === 'all'), (e, names) => ok(check(makeMelody(e), names.map(note)).mistakes));

const examples = [];
const dayOf = (time) => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const usualName = (w) => titleOf({ ...exercisesOf(w).at(-1), name: undefined });
const subjectOf = (w) => stepOf(byId(w.item))?.subject.title; // not when it comes from a newer version
const about = (w) => el('p', 'soft', [subjectOf(w), dayOf(w.finished ?? w.made)].filter(Boolean).join(' · '));

// The names of the voices, from the top down.
function namesOf(w) {
  const cantus = ui.staffNames.cantus.replace('|', ' ');
  if (w.kind === 'cantus') return [cantus];
  if (w.free) return voicesOf(w.kind).map((name) => t(name));
  if (['above', 'below'].includes(w.position)) return w.position === 'above' ? [ui.yourLine, cantus] : [cantus, ui.yourLine];
  return placesFor(w.kind).map((name) => (name === w.position ? cantus : t(name)));
}
function save(w, example, kind) {
  const title = w.name || usualName(w), names = namesOf(w), { begin, end, span } = example.score.clock;
  const piece = {
    title, about: '', signature: 0, begin, end, span, bpm: quarters(settings.bpm), sound: settings.sound,
    parts: example.score.voices().map((voice, k) => ({ ...voice, name: names[k] })),
  };
  return giveFile(kind === 'midi' ? new File([toMidi(piece)], fileName(title) + '.mid', { type: 'audio/midi' })
    : new File([toMusicXml(piece)], fileName(title) + '.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }));
}

function button(text, onclick, className = '') {
  const node = el('button', className, text);
  node.onclick = onclick;
  return node;
}

// Remove takes the card away and leaves a way back.
function removable(w, node, redraw = () => {}) {
  const back = button(ui.workBack, () => { saveWork(w); show(true); redraw(); remove.focus(); });
  const gone = el('p', 'soft', ui.workRemoved, ' ', back);
  const show = (there) => { node.hidden = !there; gone.hidden = there; };
  const remove = button(ui.workRemove, () => { stopPlaying(); removeWork(w); show(false); back.focus(); }, 'quiet');
  show(true);
  return { remove, node: el('div', '', node, gone) };
}

function finishedCard(w) {
  const example = makeExample(pictureOf(w));
  examples.push(example);
  // The name is a text field that looks like a heading.
  const name = Object.assign(el('input', 'work-name'), { type: 'text', maxLength: 80, value: w.name || usualName(w) });
  name.setAttribute('aria-label', ui.workName);
  name.onchange = () => {
    w.name = name.value.trim() || undefined;
    if (w.name === usualName(w)) w.name = undefined;
    name.value = w.name ?? usualName(w);
    saveWork(w);
  };
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  const node = el('section', 'work', name, about(w), example.node);
  const card = removable(w, node, example.draw);
  const known = Boolean(byId(w.item));
  node.append(el('div', 'work-buttons',
    known ? link(openPart(w), 'button', ui.workEdit) : null,
    known && w.kind !== 'cantus' && !w.free ? link(`exercise.html?exercise=piece-${w.id}-cantus`, 'button', ui.workCantus) : null,
    el('span', 'saves', el('span', 'soft', ui.saveAs + ' '), button(ui.saveScore, () => save(w, example, 'score')), ' ', button(ui.saveMidi, () => save(w, example, 'midi'))),
    card.remove));
  return card.node;
}

function openCard(w) {
  const node = el('section', 'work', el('strong', '', w.name || usualName(w)), about(w));
  const card = removable(w, node);
  node.append(el('div', 'work-buttons', byId(w.item) ? link(openPart(w), 'button', ui.workContinue) : null, card.remove));
  return card.node;
}

await startPage(ui, () => examples.forEach((example) => example.draw()));
document.title = `${ui.yourWork} · ${ui.appName}`;
const all = works(), finished = all.filter(isFinished), open = all.filter((w) => !isFinished(w));
$('#lesson').replaceChildren(
  el('h1', '', ui.yourWork),
  el('p', 'lead', all.length ? ui.workIntro : ui.workNone),
  all.length ? '' : el('p', '', link(addressOf(byId('own-1')), 'button main', ui.workFirst)),
  ...finished.map(finishedCard),
  open.length ? el('h2', '', t('workOpen')) : '',
  ...open.map(openCard),
);
const drawAll = () => examples.forEach((example) => example.draw());
drawAll();
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(drawAll, 100); });
