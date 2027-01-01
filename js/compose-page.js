// "Compose": write up to four voices freely and see their intervals. Nothing is judged and nothing is blocked.
// What a composition is and what is measured stands in js/composition.js.

import { $, $$, el, fill, startPage, pageAddress, giveFile } from './page.js';
import { ui, t } from './content.js';
import { Score } from './score.js';
import { note, fromStep, fromMidi, inKey, pretty } from './music.js';
import { CELLS, REST, put, cellOf, sizeOf, roomAt, fitting, dotted } from './rhythm.js';
import { playNotes, notesFrom, newPlaces, getReady } from './sound.js';
import { play, stopPlaying, playAgain, speedControl, soundControl, stopButton, showTransport } from './player.js';
import { STARTS, groupOf, bpmOf } from './tempo.js';
import { settings, keep } from './settings.js';
import { buildPiano, paintPiano, revealKey } from './keyboard.js';
import { midiInputs, pickInput, listenTo, midiSupported, connectMidi } from './midi.js';
import { fileName, toMidi, toMusicXml } from './export.js';
import {
  KIND, NAMES, CLEFS, RANGES, MOST_VOICES, MOST_BARS, decode, encode, resize, barsShown, barsWritten, placesIn, sounding,
  lowestRows, pairRow, against, compositionOf, compositions, saveComposition,
} from './composition.js';

const narrow = matchMedia('(max-width: 500px), (max-width: 700px) and (min-height: 501px)');
const sideways = matchMedia('(min-width: 501px) and (max-height: 500px)');
const LINES = { treble: [30, 38], bass: [18, 26] }; // the bottom and top line of a staff, as steps

// ------------------------------------------------------------- the composition

const asked = new URLSearchParams(location.search);
const stored = asked.has('new') ? undefined : asked.has('work') ? compositionOf(asked.get('work')) : compositions()[0];
const work = stored ?? { id: 'c' + Date.now().toString(36), kind: KIND, made: Date.now(), signature: 0, voices: CLEFS[2].map((clef) => ({ clef, line: '' })) };
let kept = Boolean(stored); // an empty one isn't stored
let voices = work.voices.map(({ clef, line }) => ({ clef, grid: decode(line) }));
let signature = work.signature;

// voice, cell: where you are. told: the note that the panel is about.
const state = { voice: 0, cell: 0, told: null, size: CELLS / 2, look: 'all', pair: [0, 1], playing: null, paused: null, undo: [] };
const heard = new Set(voices.map((_, v) => v));

const usualName = () => t('compositionName', { day: new Date(work.made).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) });
const nameOfVoice = (v) => t(NAMES[voices.length][v]);

function save() {
  kept ||= barsWritten(voices) > 0;
  if (!kept) return;
  saveComposition({ ...work, changed: Date.now(), signature, voices: voices.map(({ clef, grid }) => ({ clef, line: encode(grid) })) });
  if (asked.get('work') !== work.id) {
    history.replaceState(null, '', '?work=' + work.id);
    asked.set('work', work.id);
  }
}

// The places of all voices in one row, voice after voice, as js/score.js wants them.
let view;
function lookAgain() {
  const bars = barsShown(voices);
  voices.forEach((voice) => (voice.grid = resize(voice.grid, bars)));
  const each = voices.map(({ grid }) => placesIn(grid));
  const starts = each.map((_, v) => each.slice(0, v).reduce((sum, { slots }) => sum + slots.length, 0));
  view = {
    bars, each, starts,
    slots: each.flatMap(({ slots }, voice) => slots.map((slot) => ({ ...slot, voice }))),
    line: each.flatMap(({ line }) => line),
    ties: each.flatMap(({ ties }) => ties),
  };
  state.cell = Math.min(state.cell, bars * CELLS - 1);
}
// The place in the row of a voice at a cell.
const placeAt = (voice, cell) => view.starts[voice] + Math.max(0, view.each[voice].slots.findLastIndex((slot) => cellOf(slot) <= cell));
const here = () => placeAt(state.voice, state.cell);
const slotHere = () => view.slots[here()];
const noteHere = () => view.line[here()];
const filled = () => Boolean(noteHere() || slotHere().rest);
const lengthHere = () => (filled() ? sizeOf(slotHere()) : fitting(state.size, cellOf(slotHere())));

// ------------------------------------------------------------- the score

const score = new Score($('#score'));
let keysOf = '';

function draw() {
  const two = state.look === 'two' && voices.length > 1;
  const names = voices.length > 1 ? voices.map((_, v) => [nameOfVoice(v)]) : null;
  const staves = voices.map(({ clef }, v) => {
    const { slots, line } = view.each[v], steps = line.filter(Boolean).map((n) => n.step);
    const [low, high] = RANGES[clef].map((name) => note(name).step);
    return { notes: line, slots, clef, low, high, room: [Math.min(LINES[clef][0], ...steps), Math.max(LINES[clef][1], ...steps)], from: view.starts[v] };
  });
  const between = Math.min(...state.pair);
  const pair = two ? pairRow(voices, state.pair) : null;
  const rows = two
    ? voices.slice(1).map((_, row) => ({ slots: row === between ? pair.slots : [], labels: row === between ? pair.labels : [], motions: [] }))
    : lowestRows(voices).map((row) => ({ ...row, motions: [] }));
  const selected = state.playing === null ? here() : null;
  score.draw({
    line: view.line, slots: view.slots, ties: view.ties, signature, staves, names, rows,
    mixed: true, free: true, goesOn: true, cantus: [], moves: [], range: [note('C4'), note('C5')], fitHeight: sideways.matches,
    selected, moment: null, playing: state.playing ?? (state.paused && markAt(state.paused.at)),
    noteClass: view.slots.map(({ voice }) => (two && !state.pair.includes(voice) ? 'dim' : '')),
    playLabel: t(slotHere().at ? 'playNote' : slotHere().bar ? 'playHere' : 'playUpbeat', { bar: slotHere().bar + 1 }),
  });
  // The motion stands between the two numbers, where there is room.
  for (const motion of pair?.motions ?? []) {
    const [from, to] = [motion.from, motion.to].map((slot) => score.at(slot));
    if (to - from >= 26) score.front.append(score.arrows((from + to) / 2, score.labelYs[between], motion));
  }
}

function drawKeys() {
  const range = RANGES[voices[state.voice].clef];
  if (keysOf !== range.join() + signature) {
    keysOf = range.join() + signature;
    buildPiano($('#piano'), range, (midi) => writeMidi(midi), signature);
  }
  const n = told()?.n;
  paintPiano($('#piano'), { chosen: n?.midi });
  revealKey($('#piano'), (noteHere() ?? n ?? fromStep(LINES[voices[state.voice].clef][0] + 4)).midi);
}

// The note that the panel is about: the one you chose or wrote last.
function told() {
  if (!state.told) return null;
  const { voice, cell } = state.told, place = voices[voice] && placeAt(voice, cell), n = view.line[place];
  return n ? { voice, cell, n, slot: view.slots[place] } : null;
}

// "major tenth", and beyond two octaves "perfect fourth + 2 octaves".
function intervalWords({ quality, number, simple }) {
  const size = ui.intervalNames[number - 1] ?? `${ui.intervalNames[simple - 1]} + ${t('octaves', { count: Math.floor((number - 1) / 7) })}`;
  return `${ui.qualities[quality]} ${size}`;
}

function drawPanel() {
  const about = told();
  const hint = [el('p', '', ui.composeHint), el('p', 'soft', state.look === 'two' ? ui.composePair : ui.composeNumbers)];
  if (!about) return $('#panel').replaceChildren(...hint);
  const rows = against(voices, about.voice, about.cell).map((other) => {
    const name = nameOfVoice(other.voice);
    if (!other.note) return el('tr', '', el('td', '', name), el('td', 'soft', ui.restsHere), el('td'));
    const { kind } = other.interval;
    return el('tr', '',
      el('td', '', `${name} ${pretty(other.note)}`, other.lowest ? el('span', 'soft', ` (${ui.lowestNote})`) : null),
      el('td', kind === 'dissonant' ? 'clash' : '', intervalWords(other.interval)),
      el('td', 'soft', other.motion ? ui[other.motion + 'Motion'] : ''));
  });
  const from = el('button', '', ui.playFromHere);
  from.onclick = () => startPlaying(about.slot.bar + about.slot.at);
  const title = t('against', { note: (voices.length > 1 ? nameOfVoice(about.voice) + ' ' : '') + pretty(about.n), bar: about.slot.bar + 1 });
  $('#panel').replaceChildren(el('h2', '', title), rows.length ? el('table', 'against', ...rows) : el('p', 'soft', ui.composeHint), el('p', '', from));
}

function drawControls() {
  const i = here(), slot = slotHere(), cell = cellOf(slot), tie = tieHere();
  const press = (node, on) => node.setAttribute('aria-pressed', on);
  $$('#looks button').forEach((b) => { press(b, b.dataset.look === state.look); b.disabled = voices.length < 2; });
  $('#pair').hidden = state.look !== 'two' || voices.length < 3;
  $('#pair').replaceChildren(...voices.map((_, v) => {
    const b = el('button', '', nameOfVoice(v));
    press(b, state.pair.includes(v));
    b.onclick = () => {
      if (state.pair.includes(v)) return;
      state.pair = [state.pair[1], v];
      hear(state.pair);
      redraw();
    };
    return b;
  }));
  $('.tempo').show?.();
  $('#voices').hidden = voices.length < 2;
  $('#voices').replaceChildren(...[null, ...voices.keys()].map((v) => {
    const b = el('button', '', v === null ? t('all') : nameOfVoice(v));
    press(b, v === null ? heard.size === voices.length : heard.has(v));
    b.onclick = () => {
      if (v === null) hear(voices.keys());
      else if (!heard.delete(v)) heard.add(v);
      if (!heard.size) hear(voices.keys()); // silence is no choice
      drawControls();
      playAgain();
    };
    return b;
  }));
  $$('[data-size]').forEach((b) => {
    press(b, Number(b.dataset.size) === lengthHere());
    b.disabled = Number(b.dataset.size) > roomAt(cell);
  });
  press($('#dot'), [6, 3].includes(lengthHere()));
  $('#dot').disabled = !dotted(lengthHere()) || dotted(lengthHere()) > roomAt(cell);
  press($('#tie'), tie >= 0 && view.ties[tie]);
  $('#tie').disabled = tie < 0;
  press($('#rest'), Boolean(slot.rest));
  $$('[data-alter]').forEach((b) => (b.disabled = !noteHere() && !told()));
  $('#delete').disabled = !filled() && i === view.starts[state.voice];
  $('#undo').disabled = !state.undo.length;
  $$('[data-save]').forEach((b) => (b.disabled = !barsWritten(voices)));
  $('#add-above').disabled = $('#add-below').disabled = voices.length >= MOST_VOICES;
  $('#remove-voice').disabled = voices.length < 2;
  $('#clef').value = voices[state.voice].clef;
  $('#key').value = signature;
  $('#to-before').disabled = i === view.starts[state.voice];
  $('#to-after').disabled = i === view.starts[state.voice] + view.each[state.voice].slots.length - 1;
  $('#piano').hidden = !settings.piano;
  $('#fold').textContent = t(settings.piano ? 'fold' : 'keyboard');
  $('#fold').setAttribute('aria-expanded', settings.piano);
}

const drawPlay = () => showTransport($('#play'), $('#stop'), state.playing !== null ? 'playing' : state.paused ? 'paused' : 'idle', t('play'));

function redraw() {
  lookAgain();
  draw();
  drawKeys();
  drawPanel();
  drawControls();
}

// ------------------------------------------------------------- writing

function remember() {
  state.undo.push({ voices: voices.map(({ clef, grid }) => ({ clef, grid: [...grid] })), signature, voice: state.voice, cell: state.cell });
  if (state.undo.length > 200) state.undo.shift();
}

// After a change: keep it, and draw it.
function changed() {
  lookAgain(); // first, because stopping draws the score
  stopPlaying();
  state.paused = null;
  save();
  redraw();
}

function select(place) {
  const slot = view.slots[place];
  state.voice = slot.voice;
  state.cell = cellOf(slot);
  if (view.line[place] || slot.rest) state.size = sizeOf(slot);
  state.told = view.line[place] ? { voice: state.voice, cell: state.cell } : state.told;
  redraw();
  score.turnTo(here());
}

// To the note before or after in the same voice.
function move(direction) {
  const first = view.starts[state.voice], last = first + view.each[state.voice].slots.length - 1;
  select(Math.max(first, Math.min(last, here() + direction)));
}
function otherVoice() {
  state.voice = (state.voice + 1) % voices.length;
  select(here());
}

// What sounds at a cell in the voices that you listen to.
function soundAt(cell) {
  const chord = voices.flatMap(({ grid }, v) => (heard.has(v) ? sounding(grid)[cell]?.n ?? [] : []));
  stopPlaying();
  if (chord.length) playNotes(settings.sound, chord.map(({ midi }) => ({ midi, at: 0, length: 1.3 }))).catch(() => notify(t('soundFailed')));
}

// Writes a note or a rest of this length where you are, and goes on to what comes after it.
function enter(n, size) {
  const cell = cellOf(slotHere()), voice = voices[state.voice];
  remember();
  voice.grid = put(voice.grid, cell, size, n);
  state.size = size;
  state.told = n === REST ? state.told : { voice: state.voice, cell };
  state.cell = Math.min(cell + size, MOST_BARS * CELLS - 1);
  changed();
  score.turnTo(here());
  if (n !== REST) soundAt(cell);
}

// A note that is there keeps its length when you give it another pitch.
const write = (n) => enter(n, noteHere() ? sizeOf(slotHere()) : fitting(state.size, cellOf(slotHere())));
const writeMidi = (midi) => write(fromMidi(midi, signature));

// The same rest once more takes it away.
function writeRest() {
  if (slotHere().rest) return erase();
  enter(REST, lengthHere());
}

function erase() {
  if (!filled()) {
    if (here() === view.starts[state.voice]) return;
    const before = view.slots[here() - 1];
    state.cell = cellOf(before);
    if (!filled()) return select(here());
  }
  const cell = cellOf(slotHere()), voice = voices[state.voice];
  remember();
  voice.grid = put(voice.grid, cell, sizeOf(slotHere()), null);
  state.cell = cell;
  state.told = null;
  changed();
}

function setLength(size) {
  const cell = cellOf(slotHere()), voice = voices[state.voice];
  if (size > roomAt(cell)) return;
  const n = slotHere().rest ? REST : noteHere();
  const change = filled() && size !== lengthHere();
  state.size = size;
  if (!change) return redraw();
  remember();
  voice.grid = put(voice.grid, cell, size, n);
  changed();
}
const setDot = () => dotted(lengthHere()) && setLength(dotted(lengthHere()));

// Which place can be tied to the one before it: where you are, or else the one after.
function tieHere() {
  return [here(), here() + 1].find((i) => {
    const slot = view.slots[i], before = view.slots[i - 1];
    return view.line[i] && before?.voice === slot.voice && view.line[i - 1]?.midi === view.line[i].midi && cellOf(before) + sizeOf(before) === cellOf(slot);
  }) ?? -1;
}
function setTie() {
  const i = tieHere();
  if (i < 0) return;
  const slot = view.slots[i], { grid } = voices[slot.voice];
  remember();
  const { again, held, ...plain } = grid[cellOf(slot)];
  grid[cellOf(slot)] = { ...plain, on: true, [view.ties[i] ? 'again' : 'held']: true };
  changed();
}

// ♭ ♮ ♯ work on the note where you are, or on the one you wrote last.
function alter(sign, relative = false) {
  const at = noteHere() ? { cell: cellOf(slotHere()), slot: slotHere(), n: noteHere() } : told();
  if (!at) return;
  const voice = voices[at.slot.voice];
  const alteration = relative ? Math.max(-1, Math.min(1, at.n.alter + sign)) : sign;
  if (alteration === at.n.alter) return;
  const n = fromStep(at.n.step, alteration), cell = cellOf(at.slot);
  remember();
  voice.grid = put(voice.grid, cell, sizeOf(at.slot), n);
  changed();
  soundAt(cell);
}

// One step up or down. In an empty place it begins next to the note before.
function shift(steps) {
  const [low, high] = RANGES[voices[state.voice].clef].map((name) => note(name).step);
  const before = view.line.slice(view.starts[state.voice], here()).findLast(Boolean);
  const step = noteHere() ? noteHere().step + steps : before ? before.step : LINES[voices[state.voice].clef][0] + 4;
  write(inKey(signature, Math.max(low, Math.min(high, step))));
}

// A letter key means the nearest note with that name.
function writeLetter(letter) {
  const near = noteHere()?.step ?? view.line.slice(view.starts[state.voice], here()).findLast(Boolean)?.step ?? LINES[voices[state.voice].clef][0] + 4;
  const options = [1, 2, 3, 4, 5, 6].map((octave) => inKey(signature, note(letter + octave).step));
  write(options.reduce((a, b) => (Math.abs(b.step - near) < Math.abs(a.step - near) ? b : a)));
}

function undo() {
  const before = state.undo.pop();
  if (!before) return;
  if (before.voices.length !== voices.length) startOver(before.voices.length);
  ({ voices, signature } = before);
  Object.assign(state, { voice: before.voice, cell: before.cell, told: null });
  changed();
}

// With another number of voices you hear all of them again.
function hear(some) {
  heard.clear();
  for (const v of some) heard.add(v);
}
function startOver(count) {
  hear(Array(count).keys());
  state.pair = [0, 1];
  if (count < 2) state.look = 'all';
  state.told = null;
}

function addVoice(below) {
  if (voices.length >= MOST_VOICES) return;
  remember();
  const at = state.voice + (below ? 1 : 0);
  voices.splice(at, 0, { clef: CLEFS[voices.length + 1][at], grid: [] });
  startOver(voices.length);
  state.voice = at;
  state.cell = 0;
  changed();
}
function removeVoice() {
  if (voices.length < 2) return;
  remember();
  voices.splice(state.voice, 1);
  startOver(voices.length);
  state.voice = Math.min(state.voice, voices.length - 1);
  changed();
}

// ------------------------------------------------------------- playing

const startOf = (i) => view.slots[i].bar + view.slots[i].at;
// The mark goes to every new note, in whichever voice.
const markAt = (time) => {
  const places = newPlaces(view.slots.length, startOf);
  return places.findLast((i) => startOf(i) <= time) ?? places[0];
};

let pause; // of what plays now
// The speed goes with what you have written so far, see js/tempo.js.
const speed = {
  get key() { return groupOf(view?.slots.filter((_, i) => view.line[i]) ?? []); },
  get start() { return STARTS[this.key]; },
};
function startPlaying(from = 0, loopFrom = from) {
  stopPlaying();
  state.paused = null;
  const end = barsWritten(voices);
  if (from >= end) return redraw();
  let now = from;
  pause = () => {
    stopPlaying();
    state.paused = { at: now, loopFrom };
    draw();
    drawPlay();
  };
  state.playing = markAt(from);
  drawPlay();
  draw();
  notify(t('loading'));
  play({
    speed,
    notes: () => voices.flatMap((_, v) => (heard.has(v) ? notesFrom(from, view.each[v].line, view.each[v].slots, view.each[v].ties) : [])),
    steps: newPlaces(view.slots.length, startOf).filter((i) => startOf(i) >= from && startOf(i) < end).map((i) => ({ place: i, at: startOf(i) - from })),
    show(i) { state.playing = i; now = startOf(i); if (!score.follow(i)) draw(); score.turnTo(i); },
    end: end - from,
    ended: () => ($('#loop').checked ? startPlaying(loopFrom) : stopPlaying()),
    again: () => startPlaying(now, loopFrom),
    loaded: () => notify(''),
    failed: () => notify(t('soundFailed')),
    stopped() { state.playing = null; draw(); drawPlay(); },
  });
}
function togglePlaying() {
  if (state.playing !== null) return pause();
  return state.paused ? startPlaying(state.paused.at, state.paused.loopFrom) : startPlaying();
}
function stopAll() {
  stopPlaying();
  state.paused = null;
  draw();
  drawPlay();
}

// ------------------------------------------------------------- the mouse and the finger

const box = $('#score');
let finger = false; // the last press was a finger. In Safari the click itself doesn't say so.
box.addEventListener('pointerdown', (event) => (finger = event.pointerType === 'touch'));
box.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || state.playing !== null) return;
  const { bar: place, note: n, onOwnStaff } = score.locate(event);
  score.hover(place, onOwnStaff ? n : null, 'plain');
});
box.addEventListener('pointerleave', () => score.hover(0, null));
box.addEventListener('click', (event) => {
  if (event.target.closest('.play-here')) return startPlaying(startOf(here()));
  const { bar: place, note: n, onOwnStaff } = score.locate(event);
  stopPlaying();
  // A finger chooses, and writes with the piano. A mouse also writes on the staff.
  if (!finger && onOwnStaff && n && view.line[place]?.step !== n.step) {
    const slot = view.slots[place];
    state.voice = slot.voice;
    state.cell = cellOf(slot);
    return write(n);
  }
  select(place);
  soundAt(state.cell);
});

// ------------------------------------------------------------- saving as a file

function saveAs(kind) {
  const title = work.name || usualName(), end = barsWritten(voices);
  const parts = score.voices().map((voice, v) => ({ ...voice, notes: voice.notes.filter((n) => n.start < end), name: voices.length > 1 ? nameOfVoice(v) : ui.voice }));
  const piece = { title, about: '', signature, begin: 0, end, span: 1, bpm: bpmOf(speed), sound: settings.sound, parts };
  return giveFile(kind === 'midi' ? new File([toMidi(piece)], fileName(title) + '.mid', { type: 'audio/midi' })
    : new File([toMusicXml(piece)], fileName(title) + '.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }));
}

// ------------------------------------------------------------- buttons and keys

const notify = (text) => ($('#notice').textContent = text);

$$('#looks button').forEach((b) => (b.onclick = () => {
  state.look = b.dataset.look;
  hear(state.look === 'two' ? state.pair : voices.keys());
  redraw();
  playAgain();
}));
$('#add-above').onclick = () => { $('#voice-menu').open = false; addVoice(false); };
$('#add-below').onclick = () => { $('#voice-menu').open = false; addVoice(true); };
$('#remove-voice').onclick = () => { $('#voice-menu').open = false; removeVoice(); };
$('#clef').onchange = (e) => { remember(); voices[state.voice].clef = e.target.value; changed(); };
$('#key').onchange = (e) => { remember(); signature = Number(e.target.value); changed(); };
$('#name').onchange = () => {
  const name = $('#name').value.trim();
  work.name = name && name !== usualName() ? name : undefined;
  $('#name').value = work.name ?? usualName();
  save();
};
$('#name').onkeydown = (e) => { if (e.key === 'Enter') $('#name').blur(); };
$('#new').onclick = () => location.assign(pageAddress('compose') + '?new');

$('#rest').onclick = writeRest;
$('#dot').onclick = setDot;
$('#tie').onclick = setTie;
$$('[data-size]').forEach((b) => (b.onclick = () => setLength(Number(b.dataset.size))));
$$('[data-alter]').forEach((b) => (b.onclick = () => alter(Number(b.dataset.alter))));
$('#delete').onclick = erase;
$('#undo').onclick = undo;
$$('[data-save]').forEach((b) => (b.onclick = () => { $('#options').open = false; saveAs(b.dataset.save); }));
$('#play').onclick = togglePlaying;
$('#stop').onclick = stopAll;
$('#to-before').onclick = () => move(-1);
$('#to-after').onclick = () => move(1);
$('#fold').onclick = () => { keep({ piano: !settings.piano }); drawControls(); };

document.addEventListener('keydown', (e) => {
  if ($('#dialog').open || e.target.matches('select, input[type=text]')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches('input[type=range]') && e.key.startsWith('Arrow')) return;
  const actions = {
    ArrowUp: () => shift(e.shiftKey ? 7 : 1),
    ArrowDown: () => shift(e.shiftKey ? -7 : -1),
    ArrowLeft: () => move(-1),
    ArrowRight: () => move(1),
    Backspace: erase, Delete: erase,
    '+': () => alter(1, true), '=': () => alter(1, true), '#': () => alter(1, true),
    '-': () => alter(-1, true),
    v: otherVoice,
    1: () => setLength(8), 2: () => setLength(4), 4: () => setLength(2), 8: () => setLength(1), 0: writeRest, '.': setDot, t: setTie,
  };
  if (!e.target.matches('button, summary, a, input[type=checkbox]')) actions[' '] = () => (e.shiftKey && state.playing === null ? startPlaying(startOf(here())) : togglePlaying());
  const action = actions[e.key] ?? (/^[a-g]$/i.test(e.key) ? () => writeLetter(e.key.toUpperCase()) : null);
  if (!action) return;
  e.preventDefault();
  action();
});
// After a click on a button the keys belong to the score again. A menu or a text field keeps the focus while you use it.
let pressed = false; // chosen with the mouse or a finger, not with the keys
addEventListener('pointerdown', () => (pressed = true), true);
addEventListener('keydown', () => (pressed = false), true);
document.addEventListener('click', (e) => {
  const field = document.activeElement?.matches('select, textarea, input:not([type=checkbox], [type=range])');
  if (e.detail > 0 && !field && e.target.closest('button, input, summary, label')) document.activeElement?.blur();
});
document.addEventListener('change', (e) => { if (pressed && e.target.matches('select')) e.target.blur(); });
document.addEventListener('click', (e) => $$('.popup').forEach((menu) => { if (!menu.contains(e.target) && e.target.isConnected) menu.open = false; }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.popup').forEach((menu) => (menu.open = false)); });

// ------------------------------------------------------------- where the buttons stand

// On a phone the tools sit at the bottom, near the thumb, and the speed and the sound in Options. See also js/exercise/screen.js.
function placeTools() {
  if (narrow.matches) $('.edit').prepend($('#tools'));
  else $('.over').append($('#tools')); // on a computer they stand over the score, out of reach of the piano
  if (sideways.matches || narrow.matches) $('#options .menu').prepend($('.tempo'), $('#sound-label'));
  else { $('#voices').after($('.tempo')); $('.tempo').after($('#sound-label')); }
  showTop(false);
}
function showTop(open) {
  document.body.classList.toggle('top-open', open);
  $('#show-top').setAttribute('aria-expanded', open);
}
$('#show-top').onclick = () => showTop(!document.body.classList.contains('top-open'));

// ------------------------------------------------------------- MIDI

function fillMidiList() {
  const inputs = midiInputs();
  const chosen = pickInput(inputs, settings.midiName);
  $('#midi').replaceChildren(new Option(inputs.length ? t('midiOff') : t('midiNone'), ''), ...inputs.map((i) => new Option(i.name, i.id)));
  $('#midi').value = settings.midiName === null ? '' : chosen?.id ?? '';
  useMidi();
}
function useMidi() {
  listenTo(midiInputs().find((i) => i.id === $('#midi').value), writeMidi);
}
async function startMidi() {
  if (!midiSupported()) return notify(t('midiUnsupported'));
  try { await connectMidi(fillMidiList); } catch { return notify(t('midiDenied')); }
  keep({ midi: true });
  $('#midi-connect').hidden = true;
  $('#midi').hidden = false;
  fillMidiList();
}
$('#midi-connect').onclick = startMidi;
$('#midi').onchange = () => {
  const chosen = midiInputs().find((i) => i.id === $('#midi').value);
  keep({ midiName: chosen ? chosen.name : null }); // null means: switched off on purpose
  useMidi();
};

// ------------------------------------------------------------- start

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');
await startPage(ui, () => draw());
getReady(settings.sound);
$('#key').replaceChildren(...ui.keys.map((name, i) => new Option(name, i - 3)));
$('#name').value = work.name ?? usualName();
stopButton($('#stop'));
speedControl($('.tempo'), speed);
soundControl($('#sound'), { failed: () => notify(t('soundFailed')) });
for (const query of [narrow, sideways]) query.addEventListener('change', () => { placeTools(); redraw(); });
placeTools();
drawPlay();
// A piece that you come back to opens at its beginning, with the first empty place of the top voice chosen.
lookAgain();
state.cell = cellOf(view.each[0].slots.find((slot, i) => !view.each[0].line[i] && !slot.rest) ?? view.each[0].slots[0]);
redraw();
score.turnTo(here());
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(draw, 100); });
new ResizeObserver(() => sideways.matches && box.clientHeight && draw()).observe(box);
if (settings.midi && midiSupported()) startMidi();
