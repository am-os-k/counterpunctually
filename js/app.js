// The exercise page: keeps track of what you wrote and connects all the parts.

import { fromStep, fromMidi, interval, note, pretty } from './music.js';
import { makeExercise, check, judge, openNotes, motion, candidates, raises } from './species1.js';
import { Score } from './score.js';
import { buildPiano, paintPiano } from './keyboard.js';
import { playNotes, silence, loadInstrument } from './sound.js';
import { midiSupported, connectMidi, midiInputs, pickInput, listenTo } from './midi.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// ---------------------------------------------------------------- loading

const [ui, words, exercises, version] = await Promise.all([
  fetch('content/en/ui.json').then((r) => r.json()),
  fetch('content/en/species1.json').then((r) => r.json()),
  fetch('content/exercises/species1-fux.json').then((r) => r.json()),
  fetch('VERSION').then((r) => r.text()),
]);
await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

// Everything is kept in this browser only.
const store = {
  get: (key, fallback) => {
    try { return JSON.parse(localStorage.getItem('cc.' + key)) ?? fallback; } catch { return fallback; }
  },
  set: (key, value) => {
    try { localStorage.setItem('cc.' + key, JSON.stringify(value)); } catch { /* private window: just don't save */ }
  },
};

// The address says which exercise: ?exercise=fux-d-above. Without it, the last one opens again.
const wanted = new URLSearchParams(location.search).get('exercise') ?? store.get('last', '');
const chosen = exercises.find((e) => e.id === wanted) ?? exercises[0];
store.set('last', chosen.id);
const ex = makeExercise(chosen);
ex.clefs = { line: bestClef(ex.answer), cantus: bestClef(ex.cantus) };

// The clef that needs the fewest ledger lines.
function bestClef(notes) {
  const outside = (bottom, top) => notes.reduce((sum, n) => sum + Math.max(0, bottom - n.step, n.step - top), 0);
  return outside(18, 26) < outside(30, 38) ? 'bass' : 'treble'; // G2 to A3, E4 to F5
}
const BARS = ex.cantus.length;
const [LOW, HIGH] = ex.range.map(note);

// A sentence from ui.json, with {names} filled in.
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');
const t = (key, values) => fill(ui[key], values);

// ---------------------------------------------------------- what is stored

const settings = { mode: 'guided', hints: true, piano: true, sound: 'piano', bpm: 86, midi: false, midiName: '', ...store.get('settings', {}) };
const saveSettings = () => store.set('settings', settings);

const emptyLine = () => Array(BARS).fill(null);
const saved = store.get('lines.' + ex.id, {});
const lines = {}; // one separate line for each mode
for (const mode of ['guided', 'practice', 'test']) {
  const names = saved[mode];
  lines[mode] = Array.isArray(names) && names.length === BARS ? names.map((n) => (n ? note(n) : null)) : emptyLine();
}
function saveLines() {
  const names = {};
  for (const mode in lines) {
    names[mode] = lines[mode].map((n, i) => (n && !(mode === settings.mode && i === state.selected && blocked()) ? n.name : null));
  }
  store.set('lines.' + ex.id, names);
}

// ------------------------------------------------------- what is going on

const state = {
  selected: 0, // the bar you are writing in
  explain: 0, // the bar the panel talks about
  result: null, // the outcome of Check
  view: 'mine', // or 'fux'
  playing: null, // the bar being played
  undo: [],
};
const line = () => lines[settings.mode];
const shownLine = () => (state.view === 'fux' ? ex.answer : line());
const guided = () => settings.mode === 'guided';
const openTest = () => settings.mode === 'test' && !state.result && state.view === 'mine';

// In guided mode: the reasons why the note in the selected bar can't stay, or null.
function blocked() {
  const n = lines.guided[state.selected];
  if (!guided() || !n) return null;
  const verdict = judge(ex, lines.guided, state.selected, n);
  return verdict.allowed ? null : verdict.reasons;
}

// ---------------------------------------------------------- writing notes

function remember() {
  state.undo.push({ mode: settings.mode, line: [...line()], selected: state.selected });
  if (state.undo.length > 200) state.undo.shift();
}

// A blocked note doesn't stay behind when you go somewhere else.
function dropBlocked() {
  if (blocked()) lines.guided[state.selected] = null;
}

// Your line as it will be when you write in this bar.
function lineFor(bar) {
  const drop = bar !== state.selected && blocked();
  return line().map((n, i) => (drop && i === state.selected ? null : n));
}

function select(bar) {
  if (bar !== state.selected) dropBlocked();
  state.selected = state.explain = Math.max(0, Math.min(BARS - 1, bar));
  draw();
  score.center(state.selected);
  $('.score-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on a phone it may have scrolled away
}

function write(n, { bar = state.selected } = {}) {
  if (state.view === 'fux') return;
  if (n.midi < LOW.midi || n.midi > HIGH.midi) {
    notify(t('outOfRange', { note: n.name.replace('#', '♯').replace('b', '♭'), low: LOW.name, high: HIGH.name }));
    return;
  }
  notify('');
  if (bar !== state.selected) dropBlocked();
  state.selected = state.explain = bar;
  remember();
  line()[bar] = n;
  state.result = null;
  saveLines();
  stopPlaying();
  sound([bar]);
  // Guided mode waits for Next, so that you can read the explanation first.
  if (!guided() && bar < BARS - 1) state.selected = bar + 1;
  draw();
  score.center(state.selected);
  if (guided()) $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function erase() {
  if (state.view === 'fux') return;
  // After writing a note in practice or test, the selection has already moved on.
  const bar = line()[state.selected] ? state.selected : state.explain;
  if (!line()[bar]) return;
  remember();
  line()[bar] = null;
  state.result = null;
  state.selected = state.explain = bar;
  saveLines();
  draw();
}

function undo() {
  while (state.undo.length) {
    const before = state.undo.pop();
    if (before.mode !== settings.mode) continue;
    lines[settings.mode] = before.line;
    state.selected = state.explain = before.selected;
    state.result = null;
    saveLines();
    draw();
    return;
  }
}

function clear() {
  if (!line().some(Boolean)) return;
  remember(); // so that Undo brings it back
  lines[settings.mode] = emptyLine();
  state.selected = state.explain = 0;
  state.result = null;
  state.view = 'mine';
  saveLines();
  draw();
  score.center(0);
}

// The bar that arrow keys and ♭ ♮ ♯ work on: the one you are reading about.
const activeBar = () => (line()[state.selected] ? state.selected : state.explain);

function shift(steps) {
  const bar = activeBar();
  const n = line()[bar] ?? ex.cantus[bar];
  // In an empty bar, begin with a third from the cantus.
  const third = Math.max(LOW.step, Math.min(HIGH.step, n.step + (ex.above ? 2 : -2)));
  const moved = fromStep(line()[bar] ? n.step + steps : third);
  write(moved, { bar });
}

function alter(sign, relative = false) {
  const bar = activeBar();
  const n = line()[bar];
  if (!n) return;
  const alteration = relative ? Math.max(-1, Math.min(1, n.alter + sign)) : sign;
  if (alteration !== n.alter) write(fromStep(n.step, alteration), { bar });
}

// A letter key means the nearest note with that name.
function writeLetter(letter) {
  const near = line()[state.selected] ?? line()[state.selected - 1] ?? line()[state.selected + 1] ?? fromStep(ex.cantus[state.selected].step + (ex.above ? 4 : -4));
  const options = [2, 3, 4, 5, 6].map((o) => note(letter + o)).filter((n) => n.step >= LOW.step && n.step <= HIGH.step);
  const distance = (n) => Math.abs(n.step - near.step);
  write(options.reduce((a, b) => (distance(b) < distance(a) ? b : a)));
}

function writeMidi(midi, fromDevice) {
  const n = fromMidi(midi);
  // On a MIDI keyboard, playing the same note again means "yes, next".
  if (fromDevice && guided() && line()[state.selected]?.midi === midi && !blocked()) return next();
  write(n);
}

// Clicking on a green C♯ gives C♯, not C.
function forGuided(bar, n) {
  if (!guided()) return n;
  const base = lineFor(bar);
  if (judge(ex, base, bar, n).allowed) return n;
  const same = candidates(ex).find((c) => c.step === n.step && c.alter && judge(ex, base, bar, c).allowed);
  return same ?? n;
}

function next() {
  if (blocked()) return;
  const empty = [...line().keys()].filter((i) => !line()[i]);
  if (guided() && line()[state.selected] && !empty.length) return runCheck();
  const after = line()[state.selected] ? empty.find((i) => i > state.selected) ?? empty[0] : undefined;
  select(after ?? (state.selected + 1) % BARS);
}

function runCheck() {
  if (blocked()) return;
  const empty = line().map((n, i) => (n ? null : i + 1)).filter(Boolean);
  if (empty.length) return notify(t('fillFirst', { bars: empty.join(', ') }));
  notify('');
  state.result = check(ex, line());
  state.showResult = true;
  if (settings.mode === 'test' && !state.result.mistakes.length) {
    store.set('passed', [...new Set([...store.get('passed', []), ex.id])]);
    drawExerciseList();
  }
  draw();
  $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// --------------------------------------------------------------- playback

let timers = [];

function sound(bars, voice = 'both', length = 1.3) {
  const notes = [];
  bars.forEach((bar, k) => {
    const mine = shownLine()[bar];
    if (voice !== 'cantus' && mine) notes.push({ midi: mine.midi, at: k * length, length });
    if (voice !== 'line') notes.push({ midi: ex.cantus[bar].midi, at: k * length, length });
  });
  return playNotes(settings.sound, notes).catch(() => notify(t('soundFailed')));
}

let playVoice = 'both';

// One bar is a whole note, counted as two beats.
const barLength = () => 120 / settings.bpm;

// from: the bar to begin with. loopFrom: where a loop goes back to.
async function startPlaying(from = 0, loopFrom = from) {
  stopPlaying();
  const length = barLength();
  const first = from;
  const bars = Array.from({ length: BARS - first }, (_, k) => first + k);
  state.playing = first;
  drawPlay();
  const token = (startPlaying.token = {});
  notify(t('loading'));
  try { await loadInstrument(settings.sound); } catch { stopPlaying(); return notify(t('soundFailed')); }
  notify('');
  if (startPlaying.token !== token) return; // stopped while loading
  sound(bars, playVoice, length);
  bars.forEach((bar, k) => timers.push(setTimeout(() => {
    state.playing = bar;
    drawScore();
    score.center(bar);
  }, k * length * 1000)));
  state.loopFrom = loopFrom;
  timers.push(setTimeout(() => ($('#loop').checked ? startPlaying(loopFrom) : stopPlaying()), bars.length * length * 1000));
}

function stopPlaying() {
  startPlaying.token = null;
  timers.forEach(clearTimeout);
  timers = [];
  silence();
  if (state.playing === null) return;
  state.playing = null;
  drawScore();
  drawPlay();
}

// After a change of sound, speed or voice: carry on from the bar that is playing.
const replay = () => state.playing !== null && startPlaying(state.playing, state.loopFrom);

const togglePlaying = () => (state.playing === null ? startPlaying() : stopPlaying());

// ---------------------------------------------------------------- drawing

const score = new Score($('#score'));

function draw() {
  drawScore();
  drawPanel();
  drawControls();
}

function drawScore() {
  const l = shownLine();
  const bad = state.view === 'mine' ? blocked() : null;
  const hidden = openTest();
  // A blocked note can clash on its way into the next bar. Then that arrow turns red.
  const badMoves = new Set((bad ?? []).filter((m) => m.from !== undefined).map((m) => m.bar));
  const wrongBars = new Set(state.result && state.view === 'mine' ? state.result.mistakes.map((m) => m.bar) : []);
  const editing = state.view === 'mine' && state.playing === null;
  const showHints = guided() && settings.hints && editing && (!l[state.selected] || bad);
  const hints = showHints ? allowedNow() : [];

  score.draw({
    cantus: ex.cantus,
    line: l,
    range: [LOW, HIGH],
    above: ex.above,
    clefs: ex.clefs,
    selected: state.playing === null ? state.selected : null,
    playing: state.playing,
    noteClass: l.map((_, i) => (wrongBars.has(i) || (bad && i === state.selected) ? 'wrong' : '')),
    hints,
    playLabel: t('playHere', { bar: state.selected + 1 }),
    labels: l.map((n, i) => (n && !hidden ? interval(ex.cantus[i], n) : null)),
    motions: l.map((n, i) => {
      if (hidden || !n || !l[i - 1]) return null;
      const mine = Math.sign(n.midi - l[i - 1].midi);
      const cantus = Math.sign(ex.cantus[i].midi - ex.cantus[i - 1].midi);
      const wrong = badMoves.has(i) || wrongBars.has(i) && state.result.mistakes.some((m) => m.bar === i && /Perfect$/.test(m.id));
      return { upper: ex.above ? mine : cantus, lower: ex.above ? cantus : mine, wrong };
    }),
  });

  paintPiano($('#piano'), {
    allowed: hints.map((n) => n.midi),
    chosen: l[state.explain]?.midi,
    cantus: ex.cantus[state.selected].midi,
  });
}

function allowedNow() {
  const without = line().map((n, i) => (i === state.selected ? null : n));
  return openNotes(ex, without)[state.selected];
}

// "an augmented fourth", "an octave", but "a unison"
const withArticle = (text) => (/^(aug|oct|ele)/.test(text) ? 'an ' : 'a ') + text;
const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number]}`;
const markText = (m) => {
  const values = m.interval ? { interval: m.id === 'sameInterval' ? words.number[m.interval.number] : intervalName(m.interval) } : {};
  if (values.interval) values.anInterval = withArticle(values.interval);
  const { title, why } = words.marks[m.id];
  const hint = /^close/.test(m.id) && raises(ex) ? ' ' + words.raiseHint : '';
  return { title: fill(title, values), why: fill(why, values) + hint };
};

// Small helper: el('p', 'soft', 'text') or el('div', '', child, child)
function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c != null));
  return node;
}

function markBox(m, level) {
  const { title, why } = markText(m);
  const where = m.from === undefined ? '' : t('moveInto', { from: m.from + 1, to: m.bar + 1 });
  return el('div', 'mark ' + level, el('strong', '', where + title), el('p', '', why));
}

function drawPanel() {
  const panel = $('#panel');
  panel.replaceChildren(...(state.result && state.showResult && state.view === 'mine' ? resultParts() : barParts(state.explain)));
}

function barParts(i) {
  const l = shownLine();
  const n = l[i];
  const heading = (text) => el('h2', '', el('span', 'soft', t('bar', { bar: i + 1 }) + ' '), text);
  const back = state.result && state.view === 'mine' ? backToResult() : null;

  if (!n) {
    const key = guided() ? (settings.hints ? 'emptyGuided' : 'emptyGuidedNoHints') : settings.mode === 'practice' ? 'emptyPractice' : 'emptyTest';
    return [heading(''), el('p', '', t(key))];
  }
  const onTop = Math.sign(n.midi - ex.cantus[i].midi);
  const pair = t(onTop > 0 ? 'above' : onTop < 0 ? 'below' : 'same', { note: pretty(n), cantus: pretty(ex.cantus[i]) });
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];

  const iv = interval(ex.cantus[i], n);
  const from = l[i - 1];
  const how = from ? words.motion[motion(ex.cantus[i - 1], ex.cantus[i], from, n)] : null;
  const parts = [];
  parts.push(el('div', 'chips', heading(pair), el('span', iv.kind, intervalName(iv)), how && el('span', '', t('motionFrom', { motion: how.name.toLowerCase(), from: i }))));

  const why = state.view === 'mine' && i === state.selected ? blocked() : null;
  if (why) {
    const onlyNext = why.every((m) => m.bar === i + 1);
    parts.push(el('p', 'bad', onlyNext ? t('clashNext', { next: i + 2 }) : t('blocked')), ...why.map((m) => markBox(m, 'mistake')));
    return parts;
  }

  const marks = check(ex, l);
  const here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view === 'fux' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));

  if (!mistakes.length) {
    const place = i === 0 ? 'first' : i === BARS - 1 ? 'last' : i === BARS - 2 ? (ex.above ? 'beforeLastAbove' : 'beforeLastBelow') : iv.kind + 'Inside';
    const sentences = [t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] })];
    const fits = !marks.mistakes.some(here); // in practice mode, praise only what is right
    if (fits && words.place[place]) sentences.push(words.place[place]);
    if (fits && i === BARS - 2 && n.alter) sentences.push(words.place.raised);
    parts.push(el('p', '', sentences.join(' ')));
    if (how) parts.push(el('p', '', how.text, ' ', fits ? moveText(from, n) : ''));
  }
  const weak = settings.mode === 'practice' && !state.result && state.view === 'mine' ? [] : marks.weak.filter(here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

function moveText(from, to) {
  const leap = interval(from, to);
  const key = from.midi === to.midi ? 'same' : leap.number <= 2 ? 'step' : leap.number <= 4 ? 'smallLeap' : 'bigLeap';
  return fill(words.line[key], { aLeap: withArticle(words.number[leap.number]) });
}

function backToResult() {
  const { mistakes, weak } = state.result;
  if (!mistakes.length && !weak.length) return null;
  const button = el('button', 'quiet back', '← ' + t('mistakes'));
  if (!mistakes.length) button.textContent = '← ' + t('check');
  button.onclick = () => { state.showResult = true; drawPanel(); };
  return button;
}

function resultParts() {
  const { mistakes, weak } = state.result;
  const count = mistakes.length;
  const title = count === 0 ? t(settings.mode === 'test' ? 'resultPassTest' : 'resultPass') : count === 1 ? t('resultFailOne') : t('resultFail', { count });
  const row = (m) => {
    const { title: name, why } = markText(m);
    const where = m.bar === null ? t('wholeLine') : t('bar', { bar: m.from !== undefined ? `${m.from + 1}–${m.bar + 1}` : m.bar + 1 });
    const button = el('button', 'row ' + m.level, el('span', 'where', where), el('span', '', el('strong', '', name), el('span', 'why', why)));
    button.onclick = () => {
      if (m.bar === null) return;
      state.showResult = false;
      select(m.bar);
      sound(m.from !== undefined ? [m.from, m.bar] : [m.bar]);
    };
    return button;
  };
  const parts = [el('h2', count ? 'bad' : 'good', title), ...mistakes.map(row)];
  if (weak.length) parts.push(el('h3', '', t('resultWeak')), ...weak.map(row));
  else if (!count) parts.push(el('p', '', t('resultWeakNone')));
  if (!count) {
    parts.push(el('p', 'soft', t('resultCompare')));
    const following = exercises[exercises.indexOf(chosen) + 1];
    if (following) parts.push(el('p', '', exerciseLink(following, t('nextExercise', { title: titleOf(following) }))));
  }
  return parts;
}

function press(buttons, isOn) {
  buttons.forEach((b) => b.setAttribute('aria-pressed', isOn(b)));
}

function drawControls() {
  const fux = state.view === 'fux';
  const n = line()[activeBar()];
  press($$('#modes button'), (b) => b.dataset.mode === settings.mode);
  press($$('#views button'), (b) => b.dataset.view === state.view);
  press($$('#voices button'), (b) => b.dataset.voice === playVoice);
  press($$('[data-alter]'), (b) => Boolean(n) && Number(b.dataset.alter) === n.alter);
  $('#views').hidden = !state.result && !fux;
  $('#mode-help').textContent = t(settings.mode + 'Help');
  $('#hints-label').hidden = !guided();
  $('#check').hidden = guided();
  $('#check').disabled = fux;
  $('#check').classList.toggle('main', line().every(Boolean));
  $('#next').hidden = !guided();
  $('#next').textContent = t(line().every(Boolean) ? 'finish' : narrow.matches ? 'nextShort' : 'next');
  $('#next').disabled = fux || Boolean(blocked()) || !line()[state.selected];
  $('#delete').disabled = fux || !n;
  $$('[data-alter]').forEach((b) => (b.disabled = fux || !n));
  $('#undo').disabled = fux || !state.undo.some((u) => u.mode === settings.mode);
  $('#clear').disabled = fux || !line().some(Boolean);
  $('#piano').hidden = !settings.piano;
  $('#fold').textContent = t(settings.piano ? 'fold' : 'keyboard'); // the triangle comes from style.css
  $('#fold').setAttribute('aria-expanded', settings.piano);
}

function drawPlay() {
  const word = t(state.playing === null ? 'play' : 'stop');
  $('#play').replaceChildren(state.playing === null ? '▶' : '■', el('span', 'word', ' ' + word));
  $('#play').setAttribute('aria-label', word);
}

const notify = (text) => ($('#notice').textContent = text);

// ----------------------------------------------------- mouse and touch

const box = $('#score');
const tip = $('#tip');
let drag = null;

function showTip(event, where) {
  if (!guided() || state.view === 'fux' || !where.onOwnStaff || !where.note || where.note.step < LOW.step || where.note.step > HIGH.step) {
    score.hover(0, null);
    tip.hidden = true;
    return;
  }
  const n = forGuided(where.bar, where.note);
  const verdict = judge(ex, lineFor(where.bar), where.bar, n);
  score.hover(where.bar, n, verdict.allowed ? 'good' : 'bad');
  tip.textContent = verdict.allowed
    ? `${pretty(n)}: ${intervalName(interval(ex.cantus[where.bar], n))}`
    : `${pretty(n)}: ${markText(verdict.reasons[0]).title}${verdict.reasons[0].bar > where.bar ? ` (${t('bar', { bar: where.bar + 2 }).toLowerCase()})` : ''}`;
  tip.className = verdict.allowed ? '' : 'bad';
  tip.hidden = false;
  const card = box.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(event.clientX - card.left + 14, card.width - tip.offsetWidth - 8) + 'px';
  tip.style.top = event.clientY - card.top - 34 + 'px';
}

box.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') {
    const where = score.locate(event);
    const inRange = where.note && where.note.step >= LOW.step && where.note.step <= HIGH.step;
    // Outside guided mode only a plain grey note follows the mouse.
    if (guided()) showTip(event, where);
    else score.hover(where.bar, where.onOwnStaff && inRange && state.view === 'mine' ? where.note : null, 'plain');
    return;
  }
  if (!drag) return;
  const steps = Math.round((drag.y - event.clientY) / 12); // 12 pixels of finger for each step
  const step = Math.max(LOW.step, Math.min(HIGH.step, drag.note.step + steps));
  if (step === drag.step) return;
  drag.step = step;
  drag.moved = true;
  score.hover(drag.bar, fromStep(step), 'plain');
});

box.addEventListener('pointerleave', () => {
  score.hover(0, null);
  tip.hidden = true;
});

// Touch: a vertical drag on a note moves it. A tap is handled by "click" below.
box.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' || state.view === 'fux') return;
  const { bar } = score.locate(event);
  const n = line()[bar];
  drag = n ? { bar, note: n, y: event.clientY, step: n.step, moved: false } : null;
  if (drag) box.setPointerCapture(event.pointerId);
});
let justDragged = false;
box.addEventListener('pointerup', () => {
  if (drag?.moved) {
    justDragged = true;
    setTimeout(() => (justDragged = false), 50);
    write(forGuided(drag.bar, fromStep(drag.step)), { bar: drag.bar });
  }
  drag = null;
});
box.addEventListener('pointercancel', () => {
  drag = null;
  score.hover(0, null);
});

box.addEventListener('click', (event) => {
  if (justDragged) return;
  if (event.target.closest('.play-here')) return startPlaying(state.selected);
  const { bar, note: n, onOwnStaff } = score.locate(event);
  state.showResult = false;
  const place = event.pointerType !== 'touch' && state.view === 'mine' && onOwnStaff && n
    && n.step >= LOW.step && n.step <= HIGH.step;
  if (!place || line()[bar]?.step === n.step) {
    stopPlaying();
    select(bar);
    if (shownLine()[bar]) sound([bar]);
    return;
  }
  tip.hidden = true;
  write(forGuided(bar, n), { bar });
});

// ------------------------------------------------------------ all controls

$$('#modes button').forEach((b) => (b.onclick = () => {
  if (b.dataset.mode === settings.mode) return;
  stopPlaying();
  dropBlocked();
  settings.mode = b.dataset.mode;
  saveSettings();
  notify('');
  Object.assign(state, { result: null, view: 'mine' });
  openFirstEmpty();
}));
$$('#views button').forEach((b) => (b.onclick = () => {
  stopPlaying();
  state.view = b.dataset.view;
  state.showResult = state.view === 'mine';
  state.explain = state.selected;
  draw();
}));
$$('#voices button').forEach((b) => (b.onclick = () => {
  playVoice = b.dataset.voice;
  drawControls();
  replay();
}));
$$('[data-alter]').forEach((b) => (b.onclick = () => alter(Number(b.dataset.alter))));
$('#delete').onclick = erase;
$('#undo').onclick = undo;
$('#clear').onclick = clear;
$('#next').onclick = next;
$('#check').onclick = runCheck;
$('#play').onclick = togglePlaying;

const showBpm = () => ($('#bpm-text').textContent = t('bpm', { bpm: settings.bpm }));
$('#bpm').value = settings.bpm;
$('#bpm').oninput = (e) => { settings.bpm = Number(e.target.value); showBpm(); };
$('#bpm').onchange = () => { saveSettings(); replay(); };
$('#bpm').setAttribute('aria-label', t('tempo'));
showBpm();
$('#sound').value = settings.sound;
$('#sound').onchange = (e) => { settings.sound = e.target.value; saveSettings(); if (state.playing !== null) replay(); else sound([state.explain]); };
$('#hints').checked = settings.hints;
$('#hints').onchange = (e) => { settings.hints = e.target.checked; saveSettings(); draw(); };
$('#fold').onclick = () => { settings.piano = !settings.piano; saveSettings(); drawControls(); };

$('#theme').onclick = () => {
  const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
  document.documentElement.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('cc.theme', document.documentElement.dataset.theme); } catch { /* not saved */ }
  drawScore();
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawScore);

document.addEventListener('keydown', (e) => {
  if ($('#dialog').open || e.target.matches('select, input[type=text]')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const onSlider = e.target.matches('input[type=range]');
  const onButton = e.target.matches('button, summary, a, input[type=checkbox]');
  if (onSlider && e.key.startsWith('Arrow')) return; // the arrow keys move the slider
  const actions = {
    ArrowUp: () => shift(e.shiftKey ? 7 : 1),
    ArrowDown: () => shift(e.shiftKey ? -7 : -1),
    ArrowLeft: () => { state.showResult = false; select(state.selected - 1); },
    ArrowRight: () => { state.showResult = false; select(state.selected + 1); },
    Backspace: erase, Delete: erase,
    '+': () => alter(1, true), '=': () => alter(1, true), '#': () => alter(1, true),
    '-': () => alter(-1, true),
  };
  if (!onButton) {
    actions[' '] = () => (e.shiftKey && state.playing === null ? startPlaying(state.selected) : togglePlaying());
    actions.Enter = () => (guided() ? !$('#next').disabled && next() : runCheck());
  }
  const action = actions[e.key] ?? (/^[a-g]$/i.test(e.key) ? () => writeLetter(e.key.toUpperCase()) : null);
  if (!action || (state.view === 'fux' && !['ArrowLeft', 'ArrowRight', ' '].includes(e.key))) return;
  e.preventDefault();
  action();
});
// After a mouse click on a button, Enter and Space belong to the exercise again.
document.addEventListener('click', (e) => {
  if (e.detail > 0 && e.target.closest('button, input, summary, label')) document.activeElement?.blur();
});

// ♭ ♮ ♯, delete, undo and Clear sit beside Options. On a phone they sit at the bottom, near the thumb.
const narrow = matchMedia('(max-width: 700px)');
const placeTools = () => (narrow.matches ? $('.edit').prepend($('#tools')) : $('#options').before($('#tools')));
narrow.addEventListener('change', () => { placeTools(); drawControls(); });
placeTools();

// The two menus close with Escape or a click anywhere else.
document.addEventListener('click', (e) => $$('.popup').forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.popup').forEach((menu) => (menu.open = false)); });

// ----------------------------------------------------- list of exercises

function titleOf(e) {
  return t('exerciseTitle', { mode: ui.modeNames[e.final], position: ui.positions[e.position] });
}

function exerciseLink(e, text) {
  const link = el('a', '', text);
  link.href = '?exercise=' + e.id;
  return link;
}

// One row for each mode: its name, then above and below.
function drawExerciseList() {
  const passed = store.get('passed', []);
  const rows = Object.keys(ui.modeNames).map((final) => el('div', 'mode-row', el('span', '', ui.modeNames[final]),
    ...exercises.filter((e) => e.final === final).map((e) => {
      const link = exerciseLink(e, ui.positions[e.position]);
      if (e === chosen) link.setAttribute('aria-current', 'page');
      if (passed.includes(e.id)) link.append(el('span', 'good', ' ✓'));
      if (passed.includes(e.id)) link.title = t('passed');
      return link;
    })));
  $('#exercises nav').replaceChildren(el('p', 'soft', t('species1')), ...rows);
}

// ------------------------------------------------------------------- MIDI

function fillMidiList() {
  const inputs = midiInputs();
  const chosen = pickInput(inputs, settings.midiName);
  $('#midi').replaceChildren(
    new Option(inputs.length ? t('midiOff') : t('midiNone'), ''),
    ...inputs.map((i) => new Option(i.name, i.id)),
  );
  $('#midi').value = settings.midiName === null ? '' : chosen?.id ?? '';
  useMidi();
}
function useMidi() {
  listenTo(midiInputs().find((i) => i.id === $('#midi').value), (midi) => writeMidi(midi, true));
}
async function startMidi() {
  if (!midiSupported()) return notify(t('midiUnsupported'));
  try {
    await connectMidi(fillMidiList);
  } catch {
    return notify(t('midiDenied'));
  }
  settings.midi = true;
  saveSettings();
  $('#midi-connect').hidden = true;
  $('#midi').hidden = false;
  fillMidiList();
}
$('#midi-connect').onclick = startMidi;
$('#midi').onchange = () => {
  const chosen = midiInputs().find((i) => i.id === $('#midi').value);
  settings.midiName = chosen ? chosen.name : null; // null means: switched off on purpose
  saveSettings();
  useMidi();
};

// ---------------------------------------------------------------- dialogs

function openDialog(html) {
  $('#dialog-body').innerHTML = html; // only our own files end up here
  $('#dialog').showModal();
}
$('#help').onclick = async () => openDialog(await (await fetch('content/en/help.html')).text());
$('#version').onclick = async () => openDialog(await (await fetch('content/en/whats-new.html')).text());

// ------------------------------------------------------------------ start

function openFirstEmpty() {
  const empty = line().findIndex((n) => !n);
  state.selected = state.explain = empty < 0 ? 0 : empty;
  draw();
  score.center(state.selected);
}

$$('[data-t]').forEach((node) => (node.textContent = t(node.dataset.t)));
$$('[data-label]').forEach((node) => {
  node.setAttribute('aria-label', t(node.dataset.label));
  if (node.tagName === 'BUTTON') node.title = t(node.dataset.label);
});
$('#title').textContent = titleOf(chosen);
document.title = titleOf(chosen) + ' · ' + t('appName');
drawExerciseList();
$('#source').textContent = t('exerciseSource', { figure: ex.figure });
$('#version').textContent = t('version', { version: version.trim() });
buildPiano($('#piano'), ex.range, (midi) => writeMidi(midi, false));
drawPlay();
openFirstEmpty();
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(drawScore, 100); });
if (settings.midi && midiSupported()) startMidi();
if (!store.get('seenHelp', false)) {
  store.set('seenHelp', true);
  $('#help').click();
}
