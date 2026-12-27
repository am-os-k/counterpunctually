// The exercise page: keeps track of what you wrote and connects all the parts.

import { fromStep, inKey, fromMidi, interval, note, pretty } from './music.js';
import * as species1 from './species1.js';
import * as shorter from './shorter.js';
import * as florid from './florid.js';
import * as three from './trio.js';
import * as three2 from './trio2.js';
import * as three3 from './trio3.js';
import * as three4 from './trio4.js';
import * as three5 from './trio5.js';
import * as four from './quartet.js';
import * as four2 from './quartet2.js';
import * as imitation from './imitation.js';
import { CLOSES, entriesIn, closesIn } from './fugue.js';
import * as harmony from './harmony.js';
import { swapPicture } from './swap.js';
import * as melody from './melody.js';
import { cellOf, sizeOf, roomAt, fitting, dotted, tiesOf, cutsOf, withCuts, REST } from './rhythm.js';
import { choicesHere } from './reasons.js';
import { makeDrill, allFound, guessBar, guessReason, showNext, showAll, remarksIn } from './drills.js';
import { Score } from './score.js';
import { buildPiano, paintPiano, revealKey } from './keyboard.js';
import { toMidi, toMusicXml } from './export.js';
import { playNotes, silence, loadChosen, chooseSound, joinTies, quarters } from './sound.js';
import { $, $$, store, el, fill, addressOf, giveFile, isDrill, markPassed, startPage } from './page.js';
import { ui, words, lessons, faulty, byFux, bellermann, inOrder, byId, openItem, stepOf, titleOf, titleOfPage, ruleLink, ruleSource, onward, t } from './content.js';
import { addMelody, canKeep } from './mine.js';
import { drawPath } from './path.js';
import { midiSupported, connectMidi, midiInputs, pickInput, listenTo } from './midi.js';

// ---------------------------------------------------------------- loading

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

// The address says what to open. Without one, the last exercise opens again.
const isExercise = (e) => !e.quiz && !e.reading; // those have their own pages
const here = inOrder.filter(isExercise);
const chosen = await openItem(isExercise, here.find((e) => e.id === store.get('last', '')) ?? here[0]);

const drill = isDrill(chosen) ? makeDrill(chosen, byFux) : null;
const ex = drill ? drill.ex : chosen.notes ? melody.makeMelody(chosen) : (chosen.figures ? harmony : chosen.imitation ? imitation : chosen.voices ? three : chosen.species === 5 ? florid : chosen.species >= 2 ? shorter : species1).makeExercise(chosen);
const inFour = ex.names === three.FOUR;
// Two voices that both have a rhythm of their own. For the screen that is a third kind of exercise in more voices.
const inTwo = Boolean(ex.imitation);
// A line of a chorale over a figured bass. The voices have a note on each beat, and a bar has three or four of them.
const inChorale = Boolean(ex.harmony);
const voiceNames = inFour ? ui.fourVoiceNames : inTwo ? [ui.voiceNames[0], ui.voiceNames[2]] : ui.voiceNames;
const threeRules = inTwo ? imitation : inChorale ? harmony : [...(inFour ? [four, four2] : [three, three2]), three3, three4, three5][ex.trio - 1];
// A melody by itself and each species have their own rules.
const { check, judge, openNotes, openAt, candidates } = ex.melody ? melody : ex.trio ? threeRules : ex.species === 5 ? florid : ex.species >= 2 ? shorter : species1;
const { motion, raises, isRaisedLeadingNote } = species1;
// The note on this line or space, as the key signature has it.
const onStaff = (step) => inKey(ex.signature, step);
const { trio } = ex; // the species in three or four voices, where several can be yours. Then the line has one of them after the other: see trio.js
document.body.classList.toggle('four', inFour);
// The voices that you switch on and off one by one, from the top staff down. Two voices, also in imitation, have both/upper/lower instead.
const switches = ex.swapped ? (ex.above ? ['own', 'cantus', 'swapped'] : ['swapped', 'cantus', 'own']) : trio && !inTwo ? ex.names : null;
if (switches) {
  // One button for each voice, after the one for all of them.
  const [all] = $$('#voices button');
  $('#voices').replaceChildren(all, ...switches.map((name) => {
    const button = el('button', '', ex.swapped ? '' : t(name)); // the names of the staves come in drawControls
    button.dataset.voice = name;
    return button;
  }));
}
// Bach harmonised some tunes several times. Then each of his versions has a button beside your line.
if (ex.versions) {
  const [first] = $$('[data-view=fux]');
  first.replaceWith(...ex.versions.map((_, k) => {
    const button = el('button', '', k ? String(k + 1) : t('version', { by: ex.answerBy, number: 1 }));
    Object.assign(button.dataset, { view: 'fux', version: k });
    button.setAttribute('aria-label', t('version', { by: ex.answerBy, number: k + 1 }));
    return button;
  }));
}
ex.clefs = { line: melody.bestClef(ex.answer?.filter(Boolean) ?? ex.range?.map(note) ?? []), cantus: ex.cantus && melody.bestClef(ex.cantus) };
// The places for notes. In first species that is one for each bar, so there "bar" can mean both.
// With more notes in a bar, a "bar" in the state, in a mark and in these functions is a place in the line.
const mixed = ex.species === 5 || trio === 5; // here you choose the length of each note, so the places change with the line
const fixedPlaces = ex.slots ?? (ex.cantus ?? ex.answer).map((_, bar) => ({ bar, at: 0, length: 1 }));
const several = fixedPlaces.some((s) => s.length < 1);
const rhythms = {}; // for each mode the places of its line, when they can change
const myPlaces = () => (mixed ? rhythms[mode] : fixedPlaces);
const varied = mixed || Boolean(ex.answerSlots); // the lines you can look at don't all have the same places
// The version by Bach that you look at, when there are several, or your own exercise.
const piece = () => (ex.versions && state.view === 'fux' ? ex.versions[state.version] : ex);
const places = () => (piece() !== ex ? piece().slots : varied && state.view === 'fux' ? ex.answerSlots ?? ex.slots : mixed && state.view === 'draft' ? drill.slots : myPlaces());
const LAST = () => places().length - 1;
const barOf = (i) => places()[i].bar + (ex.begin ? 0 : 1); // the number printed above the score. An upbeat is bar 0
const barName = (bar) => t(bar ? 'bar' : 'upbeat', { bar });
const under = (i) => (inChorale ? chordOf(shownLine(), i)[3] : inTwo ? chordOf(shownLine(), i)[1 - places()[i].voice] : ex.cantus[places()[i].bar]);
// The place of the note before this one in the same voice. The first note of a voice has none.
const before = (i) => (trio && Object.values(shown().starts).includes(i) ? -1 : i - 1);
// The exercise as the rules want it: with the places as they are now, and the length of the note you will write.
const laid = (slots) => (trio ? three.withPlaces(ex, slots) : { ...ex, slots });
const mine = () => (mixed ? { ...laid(myPlaces()), size: state.size } : ex);
const shown = () => (piece() !== ex ? piece() : varied ? laid(places()) : ex);
// Can you choose how long the note in this place is? Not in the last bar, and in three voices only in the voice that moves.
const isFree = (i) => mixed && (trio ? (inTwo ? !isGiven(i) : places()[i].voice === ex.moving) && barOf(i) < ex.cantus.length : i < LAST());
// In fourth and fifth species the same note again after the bar line is a note held over.
const tied = (l, i) => (trio ? Boolean(threeRules.isHeld?.(shown(), l, i)) : mixed ? tiesOf(places(), l)[i] : ex.species === 4 && shorter.isTie(places(), l, i));
// The three notes that sound at this place. While one voice still rests, the moment it comes in counts.
const atOf = (i) => places()[i].at || (places()[i].bar === 0 && ex.moving >= 0 ? shown().tracks[ex.moving][0].at : 0);
const chordOf = (l, i) => (inTwo || inChorale ? threeRules : three).chordAt(shown(), l, places()[i].bar, atOf(i));
function placeName(i) {
  const { at, length, voice } = places()[i];
  if (inChorale) return t(!barOf(i) ? 'upbeatVoice' : (at * 4) % 1 ? 'barVoiceBeatHalf' : 'barVoiceBeat', { bar: barOf(i), voice: voiceNames[voice], beat: Math.floor(at * 4) + 1 });
  if (trio && isFree(i)) return t((at * 8) % 2 ? 'barVoiceBeatHalf' : 'barVoiceBeat', { bar: barOf(i), voice: voiceNames[voice], beat: Math.floor(at * 4) + 1 });
  if (trio) return t(length === 1 ? 'barVoice' : length < 0.5 ? 'barVoiceNote' : at ? 'barVoiceSecond' : 'barVoiceFirst', { bar: barOf(i), voice: voiceNames[voice], note: at / length + 1 });
  if (mixed && i < LAST()) return t((at * 8) % 2 ? 'barBeatHalf' : 'barBeat', { bar: barOf(i), beat: Math.floor(at * 4) + 1 });
  return t(length === 1 ? 'bar' : length < 0.5 ? 'barNote' : at ? 'barSecond' : 'barFirst', { bar: barOf(i), note: at / length + 1 });
}
const isGiven = (bar) => (inTwo ? imitation.isGiven(ex, places()[bar]) : Boolean(ex.given?.[bar])); // written by Fux, not by you
const isRest = (i) => Boolean(places()[i]?.rest);
const isFull = () => line().every((n, i) => n || isRest(i));
// The lowest and highest note on offer, in three voices for the voice you are writing.
const rangeAt = (i) => (trio ? piece().ranges[places()[i].voice] : ex.range).map(note);
const inRange = (n, i) => rangeAt(i)[0].step <= n.step && n.step <= rangeAt(i)[1].step;


// ---------------------------------------------------------- what is stored

const settings = { mode: 'guided', hints: true, piano: true, sound: 'piano', bpm: 86, midi: false, midiName: '', ...store.get('settings', {}) };
const saveSettings = () => store.set('settings', settings);

// Practice gives help, the test gives none. In further practice you choose.
const { id: step, about: stepAbout, items: stepItems } = stepOf(chosen);
const MODES = { practice: ['guided', 'practice'], test: ['test'] }[step] ?? ['guided', 'practice', 'test'];
let mode = drill ? 'drill' : step === 'practice' ? chosen.opens ?? 'guided' : step === 'test' ? 'test' : settings.mode;

const florids = inTwo ? imitation : trio ? three5 : florid; // where lines with mixed lengths are stored and written
const LENGTH = mixed ? florids.cellsOf(ex) : fixedPlaces.length; // of a line as it is stored
const emptyLine = () => Array.from({ length: LENGTH }, (_, i) => ex.given?.[i] ?? null);
// With mixed lengths a stored line is a row of eighth notes. Here it gets its notes and its places.
function unpack(mode, stored) {
  if (!mixed) return (lines[mode] = stored);
  ({ slots: rhythms[mode], line: lines[mode] } = florids.fromRow(ex, stored));
}
// A line that comes in later than its first place has rests until then.
const waits = (row) => (mixed ? florids.waits(ex, row) : row);
const pack = (mode, line) => (mixed ? florids.toRow(laid(rhythms[mode]), line) : line);
// The stored names, with ex.given in their places, become notes again.
const fromNames = (names) => names.map((n, i) => ex.given?.[i] ?? (n === REST.name ? REST : n ? note(n) : null));
// Where the notes of a line begin and end, and which are held over.
const shapeOf = (slots, line) => JSON.stringify([slots, tiesOf(slots, line)]);

const saved = store.get('lines.' + ex.id, {});
const lines = {}; // one separate line for each mode
for (const mode of ['guided', 'practice', 'test']) {
  const names = saved[mode];
  unpack(mode, Array.isArray(names) && names.length === LENGTH ? waits(withCuts(fromNames(names), saved.cuts?.[mode])) : emptyLine());
}
if (drill) {
  lines.drill = [...drill.draft];
  rhythms.drill = drill.slots;
}
function saveLines() {
  if (drill) return; // a drill starts afresh each time
  const names = {}, cuts = {};
  const refused = blocked();
  for (const each in lines) {
    const kept = lines[each].map((n, i) => (n && !(each === mode && i === state.selected && refused) ? n : null)), row = pack(each, kept);
    names[each] = row.map((n) => n?.name ?? null);
    if (!mixed) continue;
    // Only when the names alone would give other notes, for instance two quarters of the same pitch in place of a half.
    const plain = florids.fromRow(ex, waits(fromNames(names[each])));
    if (shapeOf(plain.slots, plain.line) !== shapeOf(rhythms[each], kept)) cuts[each] = cutsOf(row);
  }
  store.set('lines.' + ex.id, Object.keys(cuts).length ? { ...names, cuts } : names);
}

// ------------------------------------------------------- what is going on

const state = {
  selected: 0, // the bar you are writing in
  explain: 0, // the bar the panel talks about
  result: null, // the outcome of Check
  view: 'mine', // or 'fux', or 'draft': the line with the mistakes in it
  version: 0, // which one by Bach, when there are several
  playing: null, // the bar being played
  undo: [],
  size: 4, // with mixed lengths: the length of the next note, in eighth notes
};
const line = () => lines[mode];
const shownLine = () => ({ fux: piece().answer, draft: drill?.draft })[state.view] ?? line();
const guided = () => mode === 'guided';
const finding = () => Boolean(drill) && !allFound(drill); // still looking for the mistakes
const looking = () => Boolean(drill?.list) && state.view === 'draft'; // reading the list of mistakes that comes with a faulty line
const wholeBar = () => finding() || looking(); // there you choose a bar, not a note
const openTest = () => mode === 'test' && !state.result && state.view === 'mine';

const passed = () => Boolean(state.result) && !state.result.mistakes.length;
// While you repair a line: is it still the one with the mistakes?
const repaired = () => Boolean(drill) && !finding() && (line().some((n, i) => n?.name !== drill.draft[i]?.name) || line().length !== drill.draft.length || (mixed && shapeOf(rhythms[mode], line()) !== shapeOf(drill.slots, drill.draft)));

// In guided mode: the reasons why the note in the selected bar can't stay, or null.
function blocked() {
  const n = lines.guided[state.selected];
  if (!guided() || !n) return null;
  const verdict = judge(mine(), lines.guided, state.selected, n);
  return verdict.allowed ? null : verdict.reasons;
}

// ---------------------------------------------------------- writing notes

function remember() {
  state.undo.push({ mode, line: [...line()], places: rhythms[mode], selected: state.selected });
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

// The first note of the bar that a note is in, and of the bar after it or before it.
const barStart = (i) => places().findIndex((s) => s.bar === places()[i].bar);
function nextTo(i, direction) {
  if (!wholeBar()) return i + direction;
  const { bar } = places()[i];
  return trio ? i + direction : Math.max(0, places().findIndex((s) => s.bar === Math.min(places().at(-1).bar, bar + direction)));
}

function select(bar, goingOn = false) {
  if (drill) drill.asking = drill.fine = null;
  if (bar !== state.selected) dropBlocked();
  state.selected = state.explain = Math.max(0, Math.min(LAST(), bar));
  takeLength(goingOn);
  draw();
  score.center(state.selected);
  $('.score-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on a phone it may have scrolled away
  if (looking()) $('#panel .here')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // there the score stays in view
}

// The arrow keys, and the arrows beside the piano on a phone: to the note before or after. Nothing is written.
function move(direction) {
  state.showResult = false;
  select(nextTo(state.selected, direction));
}

// ------------------------------- the length of the notes, when you choose it

// On a note that is there, the buttons show and change its length. In an empty place or on a rest they set the length of what you
// write next. All of it is described in docs/note-entry.md.
const cellHere = (i = state.selected) => cellOf(myPlaces()[i]);
const lengthHere = () => (line()[state.selected] ? sizeOf(myPlaces()[state.selected]) : fitting(state.size, cellHere()));
const LENGTHS = [8, 4, 2, 1]; // without a dot
// goingOn: you have just written something, and what you chose for it stays chosen, unless a note is there.
function takeLength(goingOn = false) {
  const i = state.selected;
  if (!isFree(i) || (goingOn && isRest(i))) return;
  if (line()[i] || isRest(i)) state.size = sizeOf(myPlaces()[i]);
  // As long as you copy the other voice, the length of the next note is known.
  else if (inTwo && guided()) {
    const copied = imitation.lengthToCome(mine(), line(), i);
    if (copied) state.size = [...LENGTHS, dotted(4), dotted(2)].includes(copied) ? copied : LENGTHS.find((size) => size <= copied);
  }
}

// Puts a note, a rest or null in the line and works out the places again. Returns the place where it now stands.
function putNote(n, bar, size) {
  if (!mixed) {
    line()[bar] = n;
    return bar;
  }
  const written = florids.putIn(mine(), line(), bar, n, size);
  [lines[mode], rhythms[mode]] = [written.line, written.ex.slots];
  return written.place;
}
const placeAt = (cell, voice) => myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) <= cell && cell < cellOf(slot) + sizeOf(slot));
const endAt = (place) => cellOf(myPlaces()[place]) + sizeOf(myPlaces()[place]);

// The first bar gets its rests. Returns where the note in this place is now.
function restUntil(bar) {
  const cell = cellHere(bar), { voice } = myPlaces()[bar];
  unpack(mode, waits(pack(mode, line())));
  return placeAt(cell, voice);
}

const canWrite = () => mixed && state.view === 'mine' && !finding() && isFree(state.selected);

function setLength(size) {
  if (!canWrite() || size > roomAt(cellHere())) return;
  const n = line()[state.selected], changes = n && size !== lengthHere();
  state.size = size;
  if (changes) {
    remember();
    state.selected = state.explain = putNote(n, state.selected, size);
    state.result = null;
    saveLines();
    stopPlaying();
  }
  draw();
}

const withDot = () => dotted(lengthHere()) ?? Infinity; // or without it again
const setDot = () => canWrite() && setLength(withDot());

// Which note does the tie button change? The selected one when it repeats the note before it, or else the note after it does.
function tieHere() {
  const l = line(), slots = myPlaces();
  return [state.selected, state.selected + 1].find((i) => i > 0 && l[i] && !isGiven(i) && l[i - 1]?.midi === l[i].midi
    && slots[i - 1].voice === slots[i].voice && endAt(i - 1) === cellOf(slots[i])) ?? -1;
}
function setTie() {
  const i = canWrite() ? tieHere() : -1;
  if (i < 0) return;
  remember();
  const { again, held, ...plain } = line()[i];
  line()[i] = { ...plain, [tied(line(), i) ? 'again' : 'held']: true };
  state.result = null;
  saveLines();
  stopPlaying();
  draw();
}

function write(n, { bar = state.selected } = {}) {
  if (state.view !== 'mine' || finding()) return;
  if (isGiven(bar)) return notify(t(!inTwo ? 'givenBar' : isRest(bar) ? 'givenRest' : 'givenStart', { bar: barOf(bar) }));
  const [low, high] = rangeAt(bar);
  if (!inRange(n, bar)) {
    notify(t('outOfRange', { note: n.name.replace('#', '♯').replace('b', '♭'), low: low.name, high: high.name }));
    return;
  }
  notify('');
  if (bar !== state.selected) dropBlocked();
  state.selected = bar;
  remember();
  const told = Boolean($('#mode-help.task'));
  const free = isFree(bar), { voice } = myPlaces()[bar];
  bar = state.selected = state.explain = putNote(n, bar);
  if (mixed && !inTwo) bar = state.selected = state.explain = restUntil(bar);
  const end = free && endAt(bar);
  state.result = null;
  saveLines();
  stopPlaying();
  sound([bar]);
  // Guided mode waits for Next, so that you can read the explanation first.
  if (inChorale && !guided() && !drill) state.selected = emptyPlaces().find((i) => startOf(i) >= startOf(bar)) ?? emptyPlaces()[0] ?? bar; // chord by chord
  else if (!guided() && !drill && (bar < LAST() || (trio && emptyPlaces().length))) {
    const empty = line().findIndex((note, i) => i > bar && !note);
    const after = free ? myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) >= end) : Math.min(LAST(), bar + 1);
    // At the end of one voice it goes on with the other.
    state.selected = ex.melody && empty > 0 ? empty : trio && (after === bar || places()[after].voice !== places()[bar].voice) ? emptyPlaces()[0] ?? after : after;
    takeLength(true);
  }
  draw();
  score.center(state.selected);
  if (told && narrow.matches) showStaves(); // what to write has made room
  if (guided()) $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// A rest gets the length you chose, or that of the note it replaces. The same rest once more takes it away.
function writeRest() {
  const { selected } = state;
  if (!canWrite()) return;
  if (isRest(selected) && sizeOf(myPlaces()[selected]) === lengthHere()) return erase();
  notify('');
  remember();
  const end = cellHere() + lengthHere(), { voice } = myPlaces()[selected];
  putNote(REST, selected);
  state.result = null;
  saveLines();
  stopPlaying();
  select(myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) >= end), true);
}

function erase() {
  if (state.view !== 'mine' || finding()) return;
  // After writing a note in practice or test, the selection has already moved on.
  let bar = line()[state.selected] || isRest(state.selected) ? state.selected : state.explain;
  if (!(line()[bar] || isRest(bar)) || isGiven(bar)) return;
  remember();
  bar = putNote(null, bar);
  state.result = null;
  state.selected = state.explain = bar;
  saveLines();
  draw();
}

function undo() {
  if (state.view !== 'mine') return;
  while (state.undo.length) {
    const before = state.undo.pop();
    if (before.mode !== mode) continue;
    lines[mode] = before.line;
    rhythms[mode] = before.places;
    state.selected = state.explain = before.selected;
    state.result = null;
    saveLines();
    draw();
    return;
  }
}

const hasOwnNotes = () => line().some((n, i) => (n || isRest(i)) && !isGiven(i));

function clear() {
  if (!hasOwnNotes()) return;
  remember(); // so that Undo brings it back
  unpack(mode, emptyLine());
  state.selected = state.explain = emptyPlaces()[0] ?? 0;
  state.result = null;
  state.view = 'mine';
  saveLines();
  draw();
  score.center(state.selected);
}

// Back to the line with the mistakes. Undo brings your repairs back.
function revert() {
  stopPlaying();
  remember();
  lines[mode] = [...drill.draft];
  rhythms[mode] = drill.slots;
  state.selected = state.explain = Math.min(state.selected, LAST());
  state.result = null;
  saveLines();
  draw();
}

// The bar that arrow keys and ♭ ♮ ♯ work on: the one you are reading about.
const activeBar = () => (line()[state.selected] ? state.selected : state.explain);

function shift(steps) {
  const bar = activeBar();
  // In an empty bar, begin with a third from the cantus, or next to the note before.
  const [low, high] = rangeAt(bar);
  const start = trio ? nearby(bar).step : ex.melody ? (line()[bar - 1] ? line()[bar - 1].step + Math.sign(steps) : ex.home.step) : under(bar).step + (ex.above ? 2 : -2);
  const moved = onStaff(line()[bar] ? line()[bar].step + steps : Math.max(low.step, Math.min(high.step, start)));
  write(moved, { bar });
}

function alter(sign, relative = false) {
  const bar = activeBar();
  const n = line()[bar];
  if (!n) return;
  const alteration = relative ? Math.max(-1, Math.min(1, n.alter + sign)) : sign;
  if (alteration !== n.alter) write(fromStep(n.step, alteration), { bar });
}

// In three voices an empty bar begins at the note before, or in the middle of the range.
const nearby = (i) => line()[before(i)] ?? (before(i + 1) === i ? line()[i + 1] : null) ?? onStaff(Math.round((rangeAt(i)[0].step + rangeAt(i)[1].step) / 2));

// A letter key means the nearest note with that name.
function writeLetter(letter) {
  const near = line()[state.selected] ?? (trio ? nearby(state.selected) : null) ?? line()[state.selected - 1] ?? line()[state.selected + 1] ?? (ex.melody ? ex.home : onStaff(under(state.selected).step + (ex.above ? 4 : -4)));
  const options = [2, 3, 4, 5, 6].map((o) => onStaff(note(letter + o).step)).filter((n) => inRange(n, state.selected));
  const distance = (n) => Math.abs(n.step - near.step);
  write(options.reduce((a, b) => (distance(b) < distance(a) ? b : a)));
}

function writeMidi(midi, fromDevice) {
  const n = inChorale ? harmony.spelled(ex, state.selected, fromMidi(midi, ex.signature)) : fromMidi(midi, ex.signature);
  // On a MIDI keyboard, playing the same note again means "yes, next".
  if (fromDevice && guided() && line()[state.selected]?.midi === midi && !blocked()) return next();
  write(n);
}

// Clicking on a green C♯ gives C♯, not C.
function forGuided(bar, n) {
  if (!guided()) return n;
  const base = lineFor(bar);
  if (judge(mine(), base, bar, n).allowed) return n;
  const same = candidates(mine(), bar).find((c) => c.step === n.step && c.name !== n.name && judge(mine(), base, bar, c).allowed);
  return same ?? n;
}

const bassFirst = (i) => inChorale && places()[i].voice === 3; // as Bach taught it
// With two lines to write, you fill one bar in both before you go on.
function emptyPlaces() {
  const empty = [...line().keys()].filter((i) => !line()[i] && !isRest(i));
  return trio ? empty.sort((a, b) => barOf(a) - barOf(b) || (places()[b].length === 1) - (places()[a].length === 1) || places()[a].at - places()[b].at || bassFirst(b) - bassFirst(a)) : empty; // the whole note first
}

// From one of your voices to the next one, in the same bar.
function selectVoice() {
  const { bar, at, voice } = places()[state.selected];
  const next = ex.own[(ex.own.indexOf(voice) + 1) % ex.own.length];
  select(inChorale ? places().findLastIndex((s) => s.voice === next && (s.bar < bar || (s.bar === bar && s.at <= at))) : places().findIndex((s) => s.bar === bar && s.voice === next));
}

function next() {
  if (blocked()) return;
  const empty = emptyPlaces();
  if (guided() && !empty.length) return runCheck();
  const later = (i) => (trio ? barOf(i) >= barOf(state.selected) : i > state.selected);
  const after = line()[state.selected] || isRest(state.selected) ? empty.find(later) ?? empty[0] : undefined;
  select(after ?? (state.selected + 1) % (LAST() + 1));
}

function runCheck() {
  if (blocked()) return;
  const empty = new Set(emptyPlaces().map(barOf));
  if (empty.size) return notify(t('fillFirst', { bars: [...empty].sort((a, b) => a - b).join(', ') }));
  notify('');
  state.result = drill ? { mistakes: drill.mistakesIn(line(), myPlaces()), weak: [] } : check(mine(), line());
  state.showResult = true;
  if (!state.result.mistakes.length && !drill?.shown) tick();
  draw();
  $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function tick() {
  markPassed(ex.id);
  drawPath(chosen);
}

// ------------------------------------------------------ spot the mistake

function sayHere() {
  guessBar(drill, state.selected);
  drawAndShowPanel();
}

function sayReason(id) {
  guessReason(drill, id);
  if (openList()) select(state.selected);
  else if (inTwo && !finding()) select(drill.found.at(-1).bar); // the voice to repair
  else drawAndShowPanel();
}

// When all mistakes of a listed line are known, you see its list beside the score before you correct it.
function openList() {
  if (!drill.list || finding()) return false;
  state.view = 'draft';
  return true;
}

function giveUp() {
  showAll(drill);
  openList();
  select(drill.mistakes[0].bar);
}

function showMistake() {
  const { bar } = showNext(drill);
  const open = openList();
  select(bar);
  if (!open) drawAndShowPanel();
}

function drawAndShowPanel() {
  draw();
  // All found: now you need the whole score, which on a small screen doesn't fit together with a long explanation.
  if (narrow.matches && !finding()) $('.score-card').scrollIntoView({ block: 'start', behavior: 'smooth' });
  else $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// --------------------------------------------------------------- playback

let timers = [];

// The voices you hear, with three staves or more. Each one can be switched on and off.
// With voices that can be swapped you begin with the line as you write it: both versions at once run in octaves.
const heard = new Set(ex.swapped ? ['own', 'cantus'] : ex.names);

// voice: 'both', 'upper' or 'lower'
function sound(bars, voice = 'both', length = 1.3) {
  if (trio) {
    const notes = bars.flatMap((i, k) => chordOf(shownLine(), i).filter(Boolean).map(({ midi }) => ({ midi, at: k * length, length })));
    return playNotes(settings.sound, notes).catch(() => notify(t('soundFailed')));
  }
  const [own, given] = ex.above ? ['upper', 'lower'] : ['lower', 'upper'];
  const notes = [];
  const pitch = voice === 'swapped' ? ex.move : (n) => n;
  bars.forEach((bar, k) => {
    const mine = shownLine()[bar];
    if (voice !== given && mine) notes.push({ midi: pitch(mine).midi, at: k * length, length });
    if (ex.cantus && voice !== own) notes.push({ midi: under(bar).midi, at: k * length, length });
  });
  return playNotes(settings.sound, notes).catch(() => notify(t('soundFailed')));
}

// Everything from this place to the end. length: how long a bar lasts.
function soundFrom(first, length) {
  if (trio) {
    const start = startOf(first), l = shownLine(), { starts, tracks } = shown();
    const notes = piece().voices.flatMap((given, voice) => {
      if (!heard.has(ex.names[voice])) return [];
      const from = starts[voice], line = from === undefined ? given : tracks[voice].map((_, i) => l[from + i]);
      // Whatever is still sounding at the start is played from there on.
      const cut = tracks[voice].map((slot, i) => {
        const begin = Math.max(timeOf(slot), start), end = timeOf(slot) + slot.length;
        return line[i] && end > begin ? { midi: line[i].midi, at: begin - start, length: end - begin } : null;
      });
      const held = (inTwo || inChorale) && from === undefined ? threeRules.givenTies(shown(), voice) : line.map((_, i) => from !== undefined && tied(l, from + i));
      return joinTies(cut, held.map((tie, i) => tie && Boolean(cut[i - 1])));
    });
    return playNotes(settings.sound, notes.map((n) => ({ midi: n.midi, at: n.at * length, length: n.length * length }))).catch(() => notify(t('soundFailed')));
  }
  const [own, given] = ex.above ? ['upper', 'lower'] : ['lower', 'upper'];
  const start = startOf(first);
  const l = shownLine(), slots = places(), ties = l.map((_, i) => tied(l, i));
  const sung = (pitch) => {
    const written = l.map((n, i) => (n && slots[i].bar + slots[i].at >= start ? { midi: pitch(n).midi, at: slots[i].bar + slots[i].at, length: slots[i].length } : null));
    return joinTies(written, ties.map((tie, i) => tie && Boolean(written[i - 1])));
  };
  const cantus = (ex.cantus ?? []).map((n, bar) => ({ midi: n.midi, at: Math.max(bar, start), length: bar + 1 - Math.max(bar, start) }));
  const plays = ex.swapped ? (voice) => heard.has(voice) : (voice) => playVoice !== (voice === 'own' ? given : own);
  const notes = [...(plays('own') ? sung((n) => n) : []), ...(plays('cantus') ? cantus : []), ...(ex.swapped && plays('swapped') ? sung(ex.move) : [])].filter((n) => n && n.at >= start && n.length > 0);
  return playNotes(settings.sound, notes.map((n) => ({ midi: n.midi, at: (n.at - start) * length, length: n.length * length }))).catch(() => notify(t('soundFailed')));
}
// When a place comes, in whole notes from the beginning of the first bar.
const timeOf = (slot) => (inChorale ? harmony.timeOf(ex, slot) : slot.bar + slot.at);
// A line that comes in after a rest still starts with the whole first bar.
const startOf = (i) => (inChorale ? timeOf(places()[i]) : places()[i].bar ? places()[i].bar + places()[i].at : i && !trio ? places()[i].at : 0);

let playVoice = 'both';

// How long a whole note lasts, in seconds.
const barLength = () => 240 / quarters(settings.bpm, inChorale);

// from: the bar to begin with. loopFrom: where a loop goes back to.
async function startPlaying(from = 0, loopFrom = from) {
  stopPlaying();
  const length = barLength();
  // The mark that moves along follows the line. In three voices that is the one with the most notes.
  // In imitation it goes to every new note of yours, in whichever voice.
  const track = inTwo || inChorale ? [...places().keys()].sort((a, b) => startOf(a) - startOf(b)).filter((i, k, all) => !k || startOf(i) > startOf(all[k - 1])) : [...places().keys()].filter((i) => !trio || places()[i].voice === (ex.moving < 0 ? ex.own[0] : ex.moving));
  const first = trio ? track.find((i) => startOf(i) >= startOf(from)) : from;
  const bars = track.filter((i) => i >= first);
  state.playing = first;
  drawPlay();
  const token = (startPlaying.token = {});
  notify(t('loading'));
  try { await loadChosen(settings); } catch { stopPlaying(); return notify(t('soundFailed')); }
  notify('');
  if (startPlaying.token !== token) return; // stopped while loading
  soundFrom(first, length);
  bars.forEach((bar) => timers.push(setTimeout(() => {
    state.playing = bar;
    drawScore();
    score.center(bar);
  }, (timeOf(places()[bar]) - startOf(first)) * length * 1000)));
  state.loopFrom = loopFrom;
  timers.push(setTimeout(() => ($('#loop').checked ? startPlaying(loopFrom) : stopPlaying()), ((ex.end ?? places().at(-1).bar + 1) - startOf(first)) * length * 1000));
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

const playFrom = () => (wholeBar() ? barStart(state.selected) : state.selected);

// After a change of speed or voice: carry on from the bar that is playing.
const replay = () => state.playing !== null && startPlaying(state.playing, state.loopFrom);

const togglePlaying = () => (state.playing === null ? startPlaying() : stopPlaying());

// ----------------------------------------------------------------- saving

// The line that you look at, with the voices around it, as a file for another program. See js/export.js.
function saveAs(kind) {
  const refused = state.view === 'mine' && blocked(); // a note that can't stay isn't saved either
  // With voices that can be swapped: the cantus with the version that you hear, or with both.
  const versions = ['own', 'swapped'].filter((voice) => heard.has(voice)), saved = versions.length ? versions : ['own'];
  const staves = score.voices().map((voice, k) => ({ ...voice, notes: voice.notes.filter(({ place }) => !(refused && place === state.selected)), name: partName(k) }));
  const parts = ex.swapped ? staves.filter((_, k) => k === 1 || saved.includes(switches[k])) : staves;
  const view = state.view === 'mine' ? '' : ` (${viewName()})`;
  const { begin, end, span } = score.clock;
  const piece = {
    title: `${stepOf(chosen).subject.title}: ${titleOf(chosen)}${view}`, about: $('#source').textContent, signature: ex.signature,
    begin, end, span, bpm: quarters(settings.bpm, inChorale), sound: settings.sound, parts,
  };
  const name = [chosen.mine ? chosen.id : chosen.address.replaceAll('/', '-'), { fux: 'answer', draft: 'mistakes' }[state.view], ex.swapped && saved.includes('swapped') && (saved.length > 1 ? 'both-ways' : 'swapped')].filter(Boolean).join('-');
  return giveFile(kind === 'midi' ? new File([toMidi(piece)], name + '.mid', { type: 'audio/midi' })
    : new File([toMusicXml(piece)], name + '.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }));
}
const viewName = () => { const [button] = $$('#views [aria-pressed=true]'); return button.getAttribute('aria-label') ?? button.textContent; };
// Whose line staff k has, counted from the top.
function partName(k) {
  const firmus = ui.staffNames.cantus.replace('|', ' ');
  if (ex.swapped) return k === 1 ? firmus : switches[k] === 'swapped' ? t('swapped') : viewName(); // the cantus stands in the middle
  if (!trio) return ex.cantus && (k === 0) !== ex.above ? firmus : viewName();
  const name = ex.names.filter((_, voice) => shown().tracks[voice].length)[k]; // a chorale can have only the tune and the bass
  return name === ex.firmus ? firmus : t(name);
}

// ---------------------------------------------------------------- drawing

const score = new Score($('#score'));
// The same two conditions as in css/style.css: a phone held upright, and one held sideways.
const narrow = matchMedia('(max-width: 500px), (max-width: 700px) and (min-height: 501px)');
const sideways = matchMedia('(min-width: 501px) and (max-height: 500px)');

function draw() {
  drawScore();
  drawPanel();
  drawControls();
}

function drawScore() {
  buildKeys();
  const l = shownLine(), slots = places();
  const bad = state.view === 'mine' ? blocked() : null;
  const hidden = openTest() || (finding() && state.view === 'mine');
  // A blocked note can clash on its way into the next bar. Then that arrow turns red.
  const badMoves = new Set((bad ?? []).filter((m) => m.from !== undefined).map((m) => m.bar));
  // While you repair a line nothing turns red. That comes with Check answer.
  const wrong = state.view === 'draft' || finding() ? drill.found : state.view === 'mine' ? state.result?.mistakes ?? [] : [];
  const wrongBars = new Set(wrong.flatMap((m) => (m.own ?? (m.inBars || inChorale ? m.places : /^trio(Beats|ThirdLeap|Near)$/.test(m.id) ? [m.from, m.bar] : m.places ? m.places.filter((i) => barOf(i) === barOf(m.bar)) : /Beats$/.test(m.id) ? [m.from, m.bar] : m.bar))));
  const editing = state.view === 'mine' && state.playing === null;
  const showHints = guided() && settings.hints && editing && ((!l[state.selected] && !(inTwo && isRest(state.selected))) || bad);
  const copy = inTwo && !hidden ? imitation.copied(shown(), l) : null; // the melody that both voices have
  const hints = showHints ? allowedNow().map((n) => ({ ...n, look: remarksOn(state.selected, n).some(aboutNote) })) : [];

  score.draw({
    fitHeight: sideways.matches,
    signature: ex.signature,
    slots: varied ? slots : ex.slots,
    mixed,
    ties: l.map((_, i) => tied(l, i)),
    cantus: ex.cantus,
    names: staffNames(),
    line: l,
    ...(trio ? (inTwo ? pairPicture : inChorale ? choralePicture : trioPicture)(l, hidden, bad ?? wrong, copy) : ex.swapped ? { range: rangeAt(0), ...swapped(l, hidden, bad ?? wrong) } : { range: rangeAt(0) }),
    above: ex.above,
    clefs: ex.clefs,
    selected: state.playing === null ? state.selected : null,
    wholeBar: wholeBar(),
    playing: state.playing,
    noteClass: l.map((_, i) => (wrongBars.has(i) || (bad && i === state.selected) ? 'wrong' : copy?.own.includes(i) ? 'copy' : isGiven(i) ? 'given' : '')),
    hints,
    playLabel: t(barOf(state.selected) ? 'playHere' : 'playUpbeat', { bar: barOf(state.selected) }),
    labels: l.map((n, i) => (ex.cantus && !trio && n && !hidden ? labelOf(i, n) : null)),
    // One voice: name the leaps between the notes.
    moves: ex.cantus || hidden ? [] : l.map((n, i) => {
      if (!n || !l[i - 1] || Math.abs(n.step - l[i - 1].step) < 2) return null;
      const red = badMoves.has(i) || (!(drill && state.view === 'mine' && !state.result) && melody.leapMark(l[i - 1], n)?.level === 'mistake');
      return { label: interval(l[i - 1], n).label, kind: red ? 'wrong' : '' };
    }),
    motions: l.map((n, i) => {
      if (!ex.cantus || trio || hidden || !n || !l[i - 1] || slots[i].at) return null; // inside a bar the cantus lies still
      const mine = Math.sign(n.midi - l[i - 1].midi);
      const cantus = Math.sign(under(i).midi - under(i - 1).midi);
      const red = badMoves.has(i) || wrong.some((m) => m.bar === i && /(Perfect|Beats)$/.test(m.id));
      return { upper: ex.above ? mine : cantus, lower: ex.above ? cantus : mine, wrong: red };
    }),
  });

  paintPiano($('#piano'), {
    allowed: hints.map((n) => n.midi),
    look: hints.filter((n) => n.look).map((n) => n.midi),
    chosen: l[state.explain]?.midi,
    cantus: ex.cantus && under(state.selected)?.midi,
  });
  revealKey($('#piano'), (l[state.explain] ?? (trio ? nearby(state.selected) : l[state.explain - 1] ?? ex.answer?.[0] ?? onStaff(under(0).step + (ex.above ? 4 : -4)))).midi);
}

// In "Find the mistakes": which staff has the cantus firmus, and whose line the others have. Imitations and chorales have none.
function staffNames() {
  if (ex.swapped) {
    const { cantus, planted, yours, swapped } = ui.staffNames;
    const line = state.view === 'fux' ? ex.answerBy : drill && !(state.view === 'mine' && repaired()) ? fill(planted, { by: ex.answerBy }) : yours;
    const names = [line, cantus, swapped].map((name) => name.split('|'));
    return ex.above ? names : names.reverse();
  }
  if (!drill || !ex.cantus || inTwo || inChorale) return null;
  const { cantus, pupil, planted, corrected, yours, inTwoLines } = ui.staffNames;
  const master = ex.answerBy ?? 'Fux';
  const line = state.view === 'fux' ? (drill.lineBy ? corrected : master) : state.view === 'mine' && repaired() ? yours
    : drill.lineBy ? inTwoLines[drill.lineBy] ?? drill.lineBy : drill.group === 'pupil' ? pupil : fill(planted, { by: master });
  const names = trio ? ex.names.map((name, voice) => (name === ex.firmus ? cantus : ex.own.includes(voice) ? line : null)) : ex.above ? [line, cantus] : [cantus, line];
  return names.map((name) => name?.split('|'));
}

// The staves for three or four voices. Under each voice but the last stands its interval with the lowest voice, as Fux prints it.
function trioPicture(l, hidden, marks) {
  const { starts, tracks } = shown();
  const here = (m, bar, voice) => barOf(m.bar) === bar + 1 && m.voices?.includes(voice);
  return {
    staves: ex.voices.map((given, voice) => {
      const from = starts[voice] ?? -1;
      const notes = from < 0 ? given : l.slice(from, from + tracks[voice].length);
      const offered = from < 0 ? given : rangeAt(from);
      const usual = given ?? offered; // without an answer, what is on offer
      const steps = usual.map((n) => n.step);
      const clef = melody.bestClef(usual);
      const [low, high] = [Math.min(...offered.map((n) => n.step)), Math.max(...offered.map((n) => n.step))];
      // Four staves, or three sideways on a phone, stand closer together, with room for Fux's own notes and yours.
      const used = [...steps, ...notes.filter(Boolean).map((n) => n.step)];
      const room = inFour || sideways.matches ? [Math.min(...used), Math.max(...used)] : [low, high];
      return { notes, slots: tracks[voice], clef, low, high, room, ...(from >= 0 && { from }) };
    }),
    // Sideways four staves would get too small to read with the intervals between them. The panel names them too.
    rows: hidden || (inFour && sideways.matches) ? [] : three.rowsOf(tracks, ex.moving, (bar, at) => three.chordAt(shown(), l, bar, at),
      (voice, bar) => marks.some((m) => /Parallel|Hidden/.test(m.id) && here(m, bar, voice) && m.voices.includes(ex.names.length - 1)),
      (voice, bar, at) => marks.some((m) => /Fourth|[dD]issonance|Clash|Pass|Resolve|[hH]eld4|prepared4|resolution[45]|Seventh/.test(m.id) && here(m, bar, voice) && places()[m.bar].at === at)),
  };
}

// Your line, the cantus firmus in the middle, and your line again where it stands after the swap.
function swapped(l, hidden, marks) {
  const usual = (ex.answer ?? rangeAt(0).slice(-1).concat(ex.cantus.map((n) => fromStep(n.step + (ex.above ? 2 : -2))))).filter(Boolean);
  const range = rangeAt(0).map((n) => n.step), used = [...usual, ...l.filter(Boolean)].map((n) => n.step);
  const room = sideways.matches ? [Math.min(...used), Math.max(...used)] : range;
  return swapPicture(ex, {
    line: l, slots: places(), ties: l.map((_, i) => tied(l, i)), usual, close: sideways.matches,
    own: { clef: ex.clefs.line, low: range[0], high: range[1], room },
    labelOf: (i, n) => (hidden ? null : labelOf(i, n)),
    wrong: (i) => marks.some((m) => m.level === 'mistake' && m.bar === i && isSwapMark(m)),
    red: (i) => marks.some((m) => m.bar === i && /(Perfect|Beats)$/.test(m.id)),
  });
}
const isSwapMark = (m) => m.id.startsWith('swap') || /(Perfect|Beats)$/.test(m.id);

// The four staves of a chorale, with Bach's figures under the bass. When you write only a bass, the middle voices stay away
// until you look at Bach's.
function choralePicture(l) {
  const { starts, tracks, voices } = shown();
  return {
    clock: ex, figures: ex.figured, pause: true, rows: [],
    staves: voices.flatMap((bach, voice) => {
      if (!tracks[voice].length) return [];
      const from = starts[voice], own = from !== undefined;
      const notes = own ? l.slice(from, from + tracks[voice].length) : bach;
      const steps = [...bach, ...notes.filter(Boolean)].map((n) => n.step), offered = own ? rangeAt(from).map((n) => n.step) : steps;
      return { notes, slots: tracks[voice], clef: melody.bestClef(bach), low: Math.min(...offered), high: Math.max(...offered), room: [Math.min(...steps), Math.max(...steps)],
        ...(own ? { from } : { ties: harmony.givenTies(shown(), voice) }) };
    }),
  };
}

// The two staves of an imitation, with the intervals between them.
function pairPicture(l, hidden, marks, copy) {
  const now = shown();
  return {
    staves: ex.names.map((_, voice) => {
      const from = now.starts[voice], own = from !== undefined;
      const notes = own ? l.slice(from, from + now.tracks[voice].length) : ex.voices[voice];
      const usual = own ? rangeAt(from) : notes.filter(Boolean), steps = usual.map((n) => n.step);
      const answer = (own ? ex.answer?.slice(ex.starts[voice], ex.starts[voice] + ex.tracks[voice].length) : notes)?.filter(Boolean);
      return { notes, slots: now.tracks[voice], clef: melody.bestClef(answer), low: Math.min(...steps), high: Math.max(...steps),
        ...(own ? { from } : { ties: imitation.givenTies(ex, voice), classes: notes.map((_, i) => (copy?.given[voice].includes(i) ? 'copy' : '')) }) };
    }),
    rows: hidden ? [] : imitation.rowsOf(now, l, (cell, kind = /Clash|Resolve|Unprepared|Parallel|Hidden|End|Close/) => marks.some((m) => kind.test(m.id) && cellOf(places()[m.bar]) === cell)),
  };
}

// In the weak half, or when it is held over, a dissonance is nothing to be alarmed about.
const labelOf = (i, n) => {
  const iv = interval(under(i), n);
  return (places()[i].at || tied(shownLine(), i)) && iv.kind === 'dissonant' ? { ...iv, kind: 'passing' } : iv;
};

function allowedNow() {
  const without = line().map((n, i) => (i === state.selected ? null : n));
  return mixed || trio ? openAt(mine(), without, state.selected) : openNotes(ex, without)[state.selected];
}

// The colour of a note says whether the note itself fits. What is unusual about its length stands in the panel.
const aboutNote = (m) => !florid.ABOUT_LENGTHS.includes(m.id);
function lengthRemarks() {
  const [first, ...others] = allowedNow().map((n) => remarksOn(state.selected, n).filter((m) => !aboutNote(m)));
  return first?.filter((m) => others.every((marks) => marks.some((x) => x.id === m.id))) ?? [];
}

// What is worth another look when this allowed note stands in place i of the line, also because of the notes after it.
function remarksOn(i, n, l = line()) {
  if (mixed) return judge(mine(), l, i, n).weak; // there the places change with the note
  return check(ex, l.map((old, k) => (k === i ? n : old))).weak.filter((m) => melody.isAbout(m, i));
}

// "an augmented fourth", "an octave", but "a unison"
const withArticle = (text) => (/^(aug|oct|ele)/.test(text) ? 'an ' : 'a ') + text;
// Between tune and bass it can be more than a twelfth. Then only what is left without the octaves counts.
const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number] ?? words.number[iv.simple === 1 ? 8 : iv.simple]}`;
// "first, second and fourth"
const listed = (names) => [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(ui.and);
// A line by an old teacher, or one with mistakes, isn't yours: then it is called by its place.
const lineName = (i, voice = places()[i]?.voice) => state.view === 'mine' && (i === null || !isGiven(i)) ? t('lineYours') : !ex.cantus ? t('lineAlone') : t('lineOf', { voice: trio ? voiceNames[voice] : ex.above ? ui.voiceNames[0] : ui.voiceNames[2] });
const lineWords = (line) => ({ line, Line: line[0].toUpperCase() + line.slice(1) });
const markText = (m) => {
  const values = m.home ? { home: pretty(m.home) } : m.interval ? { interval: m.id === 'sameInterval' ? words.number[m.interval.number] : intervalName(m.interval) } : {};
  if (m.voices) values.voices = listed(m.voices.map((v) => voiceNames[v]));
  if (m.chord) Object.assign(values, chordWords(m.chord));
  if (m.n) values.note = pretty(m.n);
  if (m.sounds) values.notes = listed([...new Set(m.sounds.map(pretty))]);
  if (m.asked) values.asked = pretty(m.asked);
  if (m.number) values.number = words.number[m.number];
  if (values.interval) values.anInterval = withArticle(values.interval);
  if (m.wanted) values.wanted = [...m.wanted].join(ui.or);
  if (m.count !== undefined) values.count = m.count;
  if (m.first) Object.assign(values, { first: pretty(m.first), then: pretty(m.then) });
  Object.assign(values, lineWords(lineName(m.bar, m.voices?.[0])));
  const id = ex.melody && m.id === 'octaveDown' ? 'octaveDownMelody' : ex.signature && /^foreignNote/.test(m.id) ? 'foreignNoteInKey' : m.id;
  const { title, why } = words.marks[id];
  const hint = /^close/.test(m.id) && raises(ex) ? ' ' + words.raiseHint : '';
  return { title: fill(title, values), why: fill(why, values) + hint, source: ruleSource(id) };
};

// Where a mistake between two notes or two bars is.
const whereTo = (m) => (barOf(m.from) === barOf(m.bar) ? t('moveInside', { bar: barOf(m.bar) }) : t('moveInto', { from: barOf(m.from), to: barOf(m.bar) }));

// The bars that a remark on the shape of the line is about: "Bars 9 to 11: "
function inBars(m) {
  const bars = [...new Set((m.bars ?? []).map(barOf))].sort((a, b) => a - b);
  if (bars.length < 2) return '';
  const inRow = bars.length > 2 && bars.at(-1) - bars[0] === bars.length - 1;
  return inRow ? t('barsTo', { from: bars[0], to: bars.at(-1) }) : t('barsAnd', { bars: listed(bars) });
}

function markBox(m, level) {
  const { title, why, source } = markText(m);
  const where = m.from !== undefined ? whereTo(m) : level === 'weak' && guided() ? inBars(m) : '';
  const rule = ruleLink(m.id, chosen);
  return el('div', 'mark ' + level, el('strong', '', where + title), el('p', '', why, rule && ' ', rule ?? ''), source ? el('p', 'source', source) : '');
}

function drawPanel() {
  const panel = $('#panel');
  panel.scrollTop = 0; // sideways on a phone the panel scrolls by itself
  if (drill && state.view !== 'fux') return panel.replaceChildren(...drillParts());
  if (drill?.list) return panel.replaceChildren(el('p', '', faulty.lines[drill.id].better), ...barParts(state.explain));
  panel.replaceChildren(...(state.result && state.showResult && state.view === 'mine' ? resultParts() : barParts(state.explain)));
}

function barParts(i) {
  const l = shownLine(), slots = places();
  const n = l[i];
  const heading = (text) => el('h2', '', el('span', 'soft', placeName(i) + ' '), text);
  const back = state.result && state.view === 'mine' ? backToResult() : null;

  if (!n) {
    const key = guided() ? (settings.hints ? 'emptyGuided' : 'emptyGuidedNoHints') : mode === 'practice' ? 'emptyPractice' : 'emptyTest';
    const holding = trio ? ex.moving === slots[i].voice && slots[i].bar && slots[i].length < 1 && !slots[i].at && l[i - 1] && (ex.trio === 4 || (ex.trio === 2 && slots[i].bar === ex.cantus.length - 2) || (mixed && slots[i - 1].at % 0.5 === 0)) : ex.species >= 4 && slots[i].at === 0 && i < LAST() && l[i - 1] && slots[i - 1].at % 0.5 === 0;
    if (isRest(i) && !inTwo) return [heading(t('aRest')), ...restParts(i), back ?? ''];
    if (isRest(i)) return [heading(''), el('p', '', t(isGiven(i) ? 'restBefore' : 'restHere', { voice: voiceNames[slots[i].voice] })), isGiven(i) ? el('p', '', imitationTask()) : ''];
    const none = mixed && guided() && settings.hints && !allowedNow().length;
    return [heading(''), inTwo && !hasOwnNotes() && (!ex.plan || sideways.matches) ? el('p', '', imitationTask()) : '', ex.swapped && !hasOwnNotes() && sideways.matches ? el('p', '', swapTask()) : '', isFree(i) ? el('p', '', t('chooseLength')) : '', inChorale && guided() ? el('p', '', askedFor(i)) : '', el('p', '', t(none ? 'noneAtLength' : key)), holding ? el('p', '', t('holdOver', { note: pretty(l[i - 1]) })) : '',
      ...(mixed && guided() && settings.hints && isFree(i) ? lengthRemarks().map((m) => markBox(m, 'weak')) : [])];
  }
  if (ex.melody) return melodyParts(i, heading, back);
  if (inTwo) return pairParts(i, heading, back);
  if (inChorale) return choraleParts(i, heading, back);
  if (trio) return trioParts(i, heading, back);
  const onTop = Math.sign(n.midi - under(i).midi);
  const pair = t(onTop > 0 ? 'above' : onTop < 0 ? 'below' : 'same', { note: pretty(n), cantus: pretty(under(i)) });
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];

  const iv = interval(under(i), n);
  const from = l[i - 1];
  const how = from && !slots[i].at ? words.motion[motion(under(i - 1), under(i), from, n)] : null;
  const crossed = onTop && onTop > 0 !== ex.above;
  const parts = [];
  parts.push(el('div', 'chips', heading(pair), el('span', labelOf(i, n).kind, intervalName(iv)), crossed ? el('span', '', t('voicesCross')) : null, ex.swapped ? el('span', labelOf(i, ex.move(n)).kind, t('swappedInterval', { interval: intervalName(interval(under(i), ex.move(n))) })) : null, how && el('span', '', t('motionFrom', { motion: how.name.toLowerCase(), from: barOf(i - 1) }))));

  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));

  if (!mistakes.length) {
    const mayLeap = slots[i].at === 0.25 && from?.step - n.step === 1; // a cambiata can begin here
    const inside = mixed ? insideMixed(i, iv, from, n) : ex.species === 4 && (slots[i].at === 0 ? tied(l, i) : iv.kind !== 'dissonant')
      ? (slots[i].at ? 'canBeHeld' : iv.kind === 'dissonant' ? 'suspension' : 'heldConsonance') : ex.species === 3 && slots[i].at ? (iv.kind !== 'dissonant' ? 'free' : mayLeap ? 'cambiata' : 'passing3') : slots[i].at ? (iv.kind === 'dissonant' ? 'passing' : 'second') : ex.species === 2 && i === LAST() - 2 && iv.simple === 5 ? 'closeFifth' : iv.kind + 'Inside';
    const place = i === slots.findIndex((s) => !s.rest) ? 'first' : i === LAST() ? 'last' : i === LAST() - 1 ? (onTop >= 0 ? 'beforeLastAbove' : 'beforeLastBelow') : inside;
    const sentences = [t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] })];
    const fits = !marks.mistakes.some(here); // in practice mode, praise only what is right
    if (fits && words.place[place]) sentences.push(words.place[place]);
    if (fits && i === LAST() - 1 && isRaisedLeadingNote(ex, n)) sentences.push(words.place.raised);
    parts.push(el('p', '', sentences.join(' ')));
    if (from && !tied(l, i)) parts.push(el('p', '', how ? how.text + ' ' : '', fits ? moveText(from, n, i) : ''));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// What you write when the voices can be swapped, and where it begins. On a phone held sideways it stands in the panel, beside the score.
const swapTask = () => t('swapTask') + ' ' + t(ex.enters === 2 ? 'swapEntersSecond' : 'swapEntersThird');

// The panel for a rest: what the marks say about it, and else that the line hasn't begun yet.
function restParts(i) {
  if (openTest()) return [el('p', '', t('restHelp'))];
  const marks = check(shown(), shownLine()), here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [], weak = remarksHere(marks, i, here);
  return [...mistakes.map((m) => markBox(m, 'mistake')), el('p', '', t(places().slice(0, i).every((s) => s.rest) ? 'restOpening' : 'restHelp')),
    ...(weak.length ? [el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak'))] : [])];
}

// Guided mode names a remark with every note it is about, also when it comes from the notes after it. Elsewhere it stands
// in one bar, and in practice it waits for Check.
function remarksHere({ weak }, i, here) {
  if (state.view !== 'mine' || state.result) return weak.filter(here);
  return guided() ? weak.filter((m) => melody.isAbout(m, i)) : mode === 'practice' ? [] : weak.filter(here);
}

// What a note can do inside the line, when its length is up to you.
function insideMixed(i, iv, from, n) {
  const { at, length } = places()[i], dissonant = iv.kind === 'dissonant';
  if (tied(shownLine(), i)) return dissonant ? 'suspension5' : 'heldConsonance';
  if (!at) return iv.kind + 'Inside';
  if (dissonant) return length === 0.125 ? 'eighth' : at === 0.25 && from.step - n.step === 1 ? 'cambiata' : 'passing3';
  return at === 0.5 && length === 0.5 ? 'canBeHeld' : 'free';
}

// Guided mode: why the note in this bar can't stay, or null.
function whyBlocked(i) {
  const why = state.view === 'mine' && i === state.selected ? blocked() : null;
  if (!why) return null;
  const when = (k) => places()[k].bar + places()[k].at;
  // A cross relation with a note of the cantus is about this note alone, so there is nothing to delete in the next bar.
  const onlyNext = why.every((m) => !(m.own?.every((k) => k === i)) && (trio && several ? when(m.bar) > when(i) + (places()[i].length < 1 ? 0 : 0.5) : barOf(m.bar) === barOf(i) + (several ? 0 : 1) && m.bar !== i));
  return [el('p', 'bad', onlyNext ? t(several ? 'clashNextNote' : 'clashNext', { next: barOf(i) + 1 }) : t('blocked')), ...why.map((m) => markBox(m, 'mistake'))];
}

// "up a third"
const moveName = (from, to) => (from.midi === to.midi ? t('moveSame') : t(to.midi > from.midi ? 'moveUp' : 'moveDown', { aLeap: withArticle(intervalName(interval(from, to))) }));

// The panel for one bar of a melody by itself.
function melodyParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[i - 1];
  if (openTest()) return [heading(pretty(n)), el('p', '', t(isGiven(i) ? 'givenNote' : 'hiddenTestMelody'))];
  const parts = [el('div', 'chips', heading(pretty(n)), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const place = { 0: 'first', [LAST() - 1]: 'beforeLast', [LAST()]: 'last' }[i];
    parts.push(el('p', '', [isGiven(i) && t('givenNote'), place && lessons.place[place], from && moveText(from, n, i)].filter(Boolean).join(' ')));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// The panel for one note in three or four voices: the chord it helps to make, and what the marks say.
function trioParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)], { bar, at, voice } = places()[i];
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];
  const chord = chordOf(l, i), bass = three.bassOf(chord);
  const full = chord.every(Boolean);
  const chips = !bass ? [] : bass === n ? chord.filter((other, v) => other && v !== voice).map((other) => interval(n, other)) : [interval(bass, n)];
  const parts = [el('div', 'chips', heading(bass && bass !== n ? t('above', { note: pretty(n), cantus: pretty(bass) }) : pretty(n)),
    ...chips.map((iv) => el('span', iv.kind, intervalName(iv))), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.places?.includes(i) && barOf(m.bar) === bar + 1;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const notes = [...new Set([...chord].reverse().filter(Boolean).map(pretty))].join(', ');
    const place = bar === 0 ? 'trioFirst' : bar === ex.cantus.length - 1 ? 'trioLast' : bar === ex.cantus.length - 2 ? 'trioClose' : null;
    const special = ex.moving < 0 || !full ? null : trio === 5 && voice === ex.moving ? mixedPlace(l, i, chord, from) : ex.trio === 4 && voice === ex.moving ? heldPlace(l, i, chord) : bar === ex.cantus.length - 2 && tied(l, three.placeOf(shown(), ex.moving, bar)) && !at ? 'trioSuspension' : voice === ex.moving && at && threeRules.isPassing(ex, bar, chord, at) ? (ex.trio === 2 ? 'trioPassing' : at === 0.25 && from?.step - n.step === 1 ? 'trio3Cambiata' : 'trio3Passing') : null;
    parts.push(el('p', '', special ? words.place[special] : full ? fill(words.chord[three.chordKind(chord)], { notes }) : words.chord.open, full && !special && place ? ' ' + words.place[place] : ''));
    if (from && !tied(l, i)) parts.push(el('p', '', moveText(from, n, i)));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// ------------------------------------------------------------ harmony

// "♯6", "6 and 5"
const signOf = ({ number, alter, alone }) => ({ 1: '♯', 0: '♮', '-1': '♭' }[alter] ?? '') + (alone ? '' : number);
const chordWords = ({ bass, word, notes }) => ({ bass: pretty(bass), figure: listed(harmony.figuresIn(word).map(signOf)), notes: listed(notes.map(({ n }) => pretty(n))) });
// What the figure at this place asks for.
function askedFor(i) {
  if (ex.free) return chosenChord(i);
  const beat = harmony.beatOf(shown(), i), { chord } = beat, figures = harmony.figuresIn(chord.word);
  const stays = ex.beats[ex.beats.indexOf(beat) - 1]?.chord === chord;
  const key = stays ? 'stays' : !figures.length ? 'plain' : figures.length === 1 && figures[0].alone ? 'sign' : chord.sixth ? 'sixth' : 'others';
  return [fill(words.asked[key], chordWords(chord)), ...tenseWords(chord)].join(' ');
}
// Which note of the chord is the dissonance, and where it goes.
const tenseWords = (chord) => [
  ...chord.tense.map((number) => fill(words.asked[harmony.HELD.includes(number) ? 'held' : 'tense'], { note: pretty(chord.notes.find((c) => c.number === number).n) })),
  ...(chord.notes.some(({ number }) => number === 2) ? [words.asked.tenseBass] : []),
];

// Without figures: the chord that you have chosen, or the ones that fit the tune and the bass.
function chosenChord(i) {
  const now = shown(), line = shownLine(), { bar, at } = now.slots[i], notes = harmony.chordAt(now, line, bar, at);
  const chord = notes.every(Boolean) ? harmony.readChord(notes) : null, named = ({ root, kind }) => fill(words.asked[kind], { root: pretty(root) });
  if (chord?.kind) {
    const heard = [fill(words.asked.is, { notes: listed(chord.notes.map(({ n }) => pretty(n))), chord: chord.kind === 'held' ? words.asked.heldChord : named(chord) })];
    return [...heard, ...tenseWords(chord)].join(' ');
  }
  const [tune, , , bass] = harmony.outerAt(now, line, i), fits = harmony.possible(now, i, line);
  if (!tune) return '';
  return fill(words.asked[!bass ? 'alone' : fits.length ? 'both' : 'neither'], { tune: pretty(tune), ...(bass && { bass: pretty(bass) }), chords: listed(fits.map(named)) });
}

// The panel for one note in a chorale: what the figure asks for, and what the marks say.
function choraleParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)];
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];
  // A note is named by its distance to the bass, and the bass by its distance to the tune.
  const now = shown(), [tune, , , bass] = chordOf(l, i), low = places()[i].voice === 3, other = low ? tune : bass;
  const onBeat = harmony.beatOf(now, i).start === harmony.cellAt(now, i);
  const parts = [el('div', 'chips', heading(other ? t(low ? 'below' : 'above', { note: pretty(n), cantus: pretty(other) }) : pretty(n)), other ? el('span', '', intervalName(interval(...(low ? [n, other] : [other, n])))) : '', from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...(guided() ? [el('p', '', askedFor(i))] : []), ...why];

  const marks = check(now, l);
  const here = (m) => (m.into ?? m.places).includes(i);
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  if (guided() || state.view !== 'mine' || state.result) parts.push(el('p', '', onBeat ? askedFor(i) : words.asked.between));
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (from && !tied(l, i) && !marks.mistakes.some(here)) parts.push(el('p', '', moveText(from, n, i)));
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// ------------------------------------------------------------ imitation

// What the exercise asks, with what the old teacher did.
const followAt = (iv, above) => (iv.semitones === 0 ? t('atUnison') : t(above ? 'atAbove' : 'atBelow', { number: withArticle(words.number[iv.number]) }));
const barsLong = (cells) => t(cells === 8 ? 'oneBar' : cells % 8 ? 'someBarsHalf' : 'someBars', { count: Math.floor(cells / 8) });
function imitationTask() {
  if (ex.plan) return fugueTask();
  const { interval: iv, above, delay, kind } = imitation.imitationIn(ex, ex.sung);
  const values = { by: ex.answerBy, lead: voiceNames[ex.lead], follow: voiceNames[1 - ex.lead], need: ex.aim, at: followAt(iv, above), after: barsLong(delay) };
  return t(ex.own.length > 1 ? 'imitationBoth' : 'imitationOne', values) + (kind === 'inverted' ? ' ' + t('imitationInverted', values) : '');
}
// What the checker recognises in the line: how the second voice follows the first.
function recognised(l) {
  if (ex.plan) return fugueHeard(l);
  const found = imitation.imitationIn(shown(), imitation.sungIn(shown(), l));
  if (!found || found.count < 2) return '';
  const values = { follow: voiceNames[1 - ex.lead], at: followAt(found.interval, found.above), after: barsLong(found.delay), count: found.count, kind: ui.imitationKinds[found.kind] };
  return t(found.count < ex.aim && !found.why ? 'copySoFar' : 'copyFound', values) + (found.count >= imitation.LEAST ? ' ' + t(found.strict ? 'copyStrict' : 'copyFree') : '');
}

// The same for a fugue: where the theme comes in, and where the voices close.
function fugueTask() {
  const { plan } = ex, follow = 1 - ex.lead;
  const barIn = (voice) => Math.floor(plan.begins[voice] / 8) + 1;
  const values = { mode: ui.modeNames[ex.final], lead: voiceNames[ex.lead], follow: voiceNames[follow], Lead: lineWords(voiceNames[ex.lead]).Line, by: ex.answerBy, bars: ex.cantus.length, leadBar: barIn(ex.lead), followBar: barIn(follow) };
  if (plan.alone) return t('fugueAnswerTask', values);
  const [first, second] = CLOSES.map((where) => [...where[ex.final]].join(ui.or));
  if (plan.whole) return t('fugueWholeTask', { ...values, first, second, final: ex.final });
  const close = plan.last ? ex.final : [first, second][plan.round - 1];
  return t(plan.round === 1 ? (ex.own.length > 1 ? 'fugueFirstBoth' : 'fugueFirstTask') : ex.own.length > 1 ? 'fugueRoundBoth' : 'fugueRoundTask', { ...values, close });
}
// Each time that the whole theme is heard, and in a whole fugue the closes too.
function fugueHeard(l) {
  const { plan } = ex, sung = imitation.sungIn(shown(), l), barAt = (cell) => Math.floor(cell / 8) + 1;
  const entries = entriesIn(plan, sung).map(({ voice, start }) => t('fugueEntry', { voice: voiceNames[voice], bar: barAt(start) }));
  if (!entries.length) return '';
  const closes = plan.whole ? closesIn(sung).map(({ cell, letter }) => t('fugueCloseIn', { note: letter, bar: barAt(cell) })) : [];
  return t('fugueHeard', { entries: listed(entries) }) + (closes.length ? ' ' + t('fugueClosesHeard', { closes: listed(closes) }) : '');
}

// The panel for one note: the interval, how it fits, and what it has to do with the other voice.
function pairParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)], { voice } = places()[i];
  if (openTest()) return [heading(pretty(n)), el('p', '', t(isGiven(i) ? 'givenStart' : 'hiddenTest'))];
  const other = under(i), iv = other && interval(other, n);
  const pair = !other ? pretty(n) : t(n.midi > other.midi ? 'above' : n.midi < other.midi ? 'below' : 'same', { note: pretty(n), cantus: pretty(other) });
  const parts = [el('div', 'chips', heading(pair), iv && el('span', iv.kind === 'dissonant' ? 'passing' : iv.kind, intervalName(iv)), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.places.includes(i);
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const inCopy = voice !== ex.lead && imitation.copied(shown(), l).own.includes(i);
    parts.push(el('p', '', !other ? t('singsAlone') : iv.kind !== 'dissonant' ? t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] }) : t(tied(l, i) || !places()[i].at ? 'heldPair' : 'passingPair', { anInterval: withArticle(intervalName(iv)) }),
      from && !tied(l, i) ? ' ' + moveText(from, n, i) : ''), inCopy ? el('p', 'copy', t(ex.plan ? 'inTheme' : 'inCopy')) : '');
  }
  const about = recognised(l);
  if (about) parts.push(el('p', 'soft', about));
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// The note that is held, or could be, in fourth species.
function heldPlace(l, i, chord) {
  const { bar, at } = places()[i];
  if (!at) return !tied(l, i) ? null : three4.isSuspended(ex, bar, chord) ? 'trioSuspension' : 'heldConsonance';
  return !three4.isPassing(ex, bar, chord, at) ? null : three4.isFourth(ex, bar, chord, at) ? 'trio4Fourth' : 'trioPassing';
}

// The same in fifth species, where all kinds of notes come together.
function mixedPlace(l, i, chord, from) {
  const { bar, at, length } = places()[i], last = ex.cantus.length - 1;
  if (tied(l, i)) return at || bar === last ? null : three5.isSuspended(ex, bar, chord) ? 'suspension5' : 'heldConsonance';
  if (!three5.isPassing(ex, bar, chord, at)) return null;
  return length === 0.125 ? 'trio5Eighth' : at === 0.25 && from?.step - l[i].step === 1 ? 'trio3Cambiata' : 'trio3Passing';
}

// The panel of a drill: find the bar, give the reason, repair, check.
function drillParts() {
  const { mistakes, found, asking, said, wrong, near, fine } = drill;
  const count = mistakes.length;
  const now = places()[state.selected].bar;
  const isHere = (m) => !m.inBars ? places()[m.bar].bar === now || (m.from !== undefined && places()[m.from].bar === now) || m.bars?.some((i) => places()[i].bar === now) : m.inBars.includes(now + 1);
  const boxOf = (m, level) => {
    const said = words.teacher[drill.id]?.[m.id];
    const box = markBox(m, level);
    if (said) box.append(el('p', 'soft', said));
    return box;
  };
  const explain = (m) => {
    if (m.inBars) return listedBox(m, isHere(m));
    const box = boxOf(m, 'mistake');
    if (count > 1 && !state.result) box.classList.toggle('here', Boolean(isHere(m)));
    return box;
  };

  const alsoTrue = drill.also.length ? el('p', 'soft', t('drillAlso', { bar: barOf(drill.askedAt), reasons: listed(drill.also.map((id) => `“${words.reasons[id]}”`)) })) : '';
  if (finding()) {
    const show = el('button', 'quiet back', t('drillShow'));
    show.onclick = showMistake;
    const all = drill.list && el('button', 'quiet back', t('drillShowAll'));
    if (all) all.onclick = giveUp;
    if (asking) {
      const ids = drill.choices ?? Object.keys(faulty.reasons).filter((id) => mistakes.some((m) => m.id === id));
      const choices = choicesHere(drill, ids).map((id) => {
        const button = el('button', said.includes(id) ? 'right' : '', (drill.list ? faulty : words).reasons[id]);
        button.disabled = wrong.includes(id) || said.includes(id);
        button.onclick = () => sayReason(id);
        return button;
      });
      return [el('h2', '', el('span', 'soft', barName(barOf(state.selected)) + ' '), t(said.length ? 'drillWhyMore' : 'drillWhy')),
        el('div', 'reasons', ...choices), near ? el('p', 'bad', nearText(near)) : '', drill.missed ? show : '', all || ''];
    }
    const remarks = typeof fine === 'number' ? remarksIn(drill, fine) : [];
    return [el('h2', '', count === 1 ? t('drillFindOne') : t(drill.list ? 'listedFind' : 'drillFindMore', { count, found: found.length, by: drill.lineBy })),
      fine === null ? '' : el('p', 'bad', fine === 'already' ? t('drillAlready') : t(remarks.length ? 'drillOnlyWeak' : 'drillFine', { bar: barOf(fine) })),
      ...remarks.map((m) => boxOf(m, 'weak')),
      el('p', '', t('drillFind')), drill.missed ? show : '', all || '', alsoTrue, ...found.map(explain)];
  }
  if (looking()) {
    const { also } = faulty.lines[drill.id];
    return [el('h2', '', t('listedMistakes', { by: drill.lineBy })), el('p', 'soft', t('listedHelp')), ...mistakes.map(explain), also ? el('p', '', also) : ''];
  }

  if (state.view === 'draft') return [el('h2', '', t('drillWas')), ...found.map(explain)];
  if (passed()) {
    return [el('h2', 'good', t(drill.shown ? 'drillDoneShown' : 'drillDone')), el('p', 'soft', t(drill.lineBy || inTwo || inChorale ? 'drillCompareBy' : 'drillCompare')), ...farewell()];
  }
  if (state.result) {
    const left = state.result.mistakes;
    return [el('h2', 'bad', left.length === 1 ? t('resultFailOne') : t('resultFail', { count: left.length })), el('p', '', t(drill.lineBy || inTwo || inChorale ? 'drillAgainBy' : 'drillAgain')), ...left.map(explain)];
  }
  return [el('h2', '', t('drillRepair')), el('p', '', t('drillRepairHelp')), el('h3', '', t('drillWas')), alsoTrue, ...(drill.list ? mistakes : found).map(explain)];
}

// Why the reason you chose isn't it.
const nearText = ([key, { between, ...values }]) => t(key, { ...values, between: between && listed(between) });

// A mistake in the words of the teacher who put it there. Pressing it goes to its bar.
function listedBox(m, here) {
  const [first, last] = [m.inBars[0], m.inBars.at(-1)];
  const button = el('button', 'row' + (here ? ' here' : ''), el('span', 'where', t('bar', { bar: first === last ? first : `${first}–${last}` })), el('span', '', faulty.lines[drill.id].mistakes[m.number]));
  if (here) button.setAttribute('aria-current', 'true');
  button.onclick = () => { stopPlaying(); select(Math.max(0, places().findIndex((s) => s.bar === first - 1))); };
  return button;
}

function moveText(from, to, i) {
  const leap = interval(from, to);
  const key = from.midi === to.midi ? 'same' : leap.number <= 2 ? 'step' : leap.number <= 4 ? 'smallLeap' : 'bigLeap';
  return fill(words.line[key], { aLeap: withArticle(words.number[leap.number]), ...lineWords(lineName(i)) });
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
  const title = count === 0 ? t(mode === 'test' ? 'resultPassTest' : 'resultPass') : count === 1 ? t('resultFailOne') : t('resultFail', { count });
  const row = (m) => {
    const { title: name, why } = markText(m);
    const where = m.bar === null ? t('wholeLine') : m.from !== undefined && barOf(m.from) !== barOf(m.bar) ? t('bar', { bar: `${barOf(m.from)}–${barOf(m.bar)}` }) : barName(barOf(m.bar));
    const button = el('button', 'row ' + m.level, el('span', 'where', where), el('span', '', el('strong', '', name), el('span', 'why', why)));
    button.onclick = () => {
      if (m.bar === null) return;
      state.showResult = false;
      select(m.bar);
      sound(m.from !== undefined ? [m.from, m.bar] : [m.bar], m.id.startsWith('swap') ? 'swapped' : 'both');
    };
    const rule = ruleLink(m.id, chosen);
    return el('div', 'result', button, rule);
  };
  const parts = [el('h2', count ? 'bad' : 'good', title), ...(!count && chosen.blank === 'all' ? offerMelody() : []), inTwo ? el('p', '', recognised(line())) : '', ...mistakes.map(row)];
  if (weak.length) parts.push(el('h3', '', t('resultWeak')), ...weak.map(row));
  else if (!count) parts.push(el('p', '', t('resultWeakNone')));
  if (!count) {
    parts.push(el('p', 'soft', t(!ex.answer ? 'noAnswer' : ex.versions ? 'answersCompare' : chosen.answerBy ? 'answerCompare' : 'resultCompare', { ...chosen, count: ex.versions?.length })));
    if (inChorale && !ex.versions) parts.push(el('p', 'soft', t('sameAsBach', { same: harmony.sameAsAnswer(ex, line()), all: line().length })));
    parts.push(...farewell());
  }
  return parts;
}

// A finished melody of your own can be the cantus firmus in every species. It is kept as it is now.
function offerMelody() {
  const notes = line().map((n) => n.name);
  if (!canKeep(notes)) return [];
  const button = el('button', '', t('mineUse'));
  button.onclick = () => {
    addMelody(notes);
    location.assign(addressOf(byId('species1-melodies')) + '#own-melodies');
  };
  return [el('p', '', t('mineOffer')), el('p', '', button)];
}

// What comes after this exercise: the button itself stands beside Options, in every view. The rest is for the panel.
const isMain = (part) => part.matches('a.main');
function farewell() {
  const rest = onward(chosen).filter((part) => !isMain(part));
  return rest.length ? [el('div', 'onward', ...rest)] : [];
}

function press(buttons, isOn) {
  buttons.forEach((b) => b.setAttribute('aria-pressed', isOn(b)));
}

// With voices that can be swapped, the buttons have the names of the staves. A phone has room for short ones only.
function nameSwitches() {
  if (!ex.swapped) return;
  staffNames().forEach((name, k) => {
    const button = $(`#voices [data-voice=${switches[k]}]`), whole = name.join(' ');
    button.textContent = narrow.matches || sideways.matches ? ui.shortNames[switches[k]] : whole;
    button.setAttribute('aria-label', whole);
  });
}

function drawControls() {
  const reading = state.view !== 'mine'; // Fux's line or the one with the mistakes: nothing to write there
  const n = line()[activeBar()];
  press($$('#modes button'), (b) => b.dataset.mode === mode);
  press($$('#views button'), (b) => b.dataset.view === state.view && Number(b.dataset.version ?? state.version) === state.version);
  press($$('#voices button'), (b) => (switches ? (b.dataset.voice === 'both' ? heard.size === switches.length : heard.has(b.dataset.voice)) : b.dataset.voice === playVoice));
  nameSwitches();
  press($$('[data-alter]'), (b) => Boolean(n) && Number(b.dataset.alter) === n.alter);
  if (ex.outer) $$('#voices button').forEach((b) => (b.hidden = b.dataset.voice !== 'both' && !shown().tracks[ex.names.indexOf(b.dataset.voice)].length));
  if (ex.versions) $('#source').textContent = sourceOf(chosen);
  $('#modes').hidden = Boolean(drill) || MODES.length < 2;
  $$('#modes button').forEach((b) => (b.hidden = !MODES.includes(b.dataset.mode)));
  // Fux's answer comes after Check. The version with the mistakes stays at hand while you repair it.
  $('#views').hidden = finding() || (!drill && (!ex.answer || (!state.result && !reading)));
  $('[data-view=draft]').hidden = !drill;
  $$('[data-view=fux]').forEach((b) => (b.hidden = !state.result || !ex.answer));
  // An upright phone has no room for this above the score, except for what to write, until the first note is there.
  const task = drill ? '' : ex.swapped ? swapTask() : ex.plan ? fugueTask() : '', first = Boolean(task) && !reading && !hasOwnNotes();
  $('#mode-help').classList.toggle('task', first);
  $('#mode-help').textContent = narrow.matches && first ? task : [task || (stepItems[0] === chosen ? stepAbout : ''), t(mode + 'Help' + (ex.melody && mode === 'practice' ? 'Melody' : ''))].filter(Boolean).join(' ');
  $('#hints-label').hidden = !guided();
  $('#lengths').hidden = !mixed || finding();
  if (mixed && !reading) {
    press($$('[data-size]'), (b) => isFree(state.selected) && Number(b.dataset.size) === lengthHere());
    $$('[data-size]').forEach((b) => (b.disabled = !isFree(state.selected) || Number(b.dataset.size) > roomAt(cellHere())));
    const tie = tieHere();
    press([$('#dot')], () => isFree(state.selected) && withDot() < lengthHere());
    press([$('#tie')], () => tie >= 0 && tied(line(), tie));
    $('#dot').disabled = !isFree(state.selected) || withDot() > roomAt(cellHere());
    $('#tie').disabled = !isFree(state.selected) || tie < 0;
  } else if (mixed) $$('#lengths button').forEach((b) => (b.disabled = true));
  // While you look for a mistake there is nothing to write yet, so the piano and its tools stay away.
  $('#tools').hidden = $('#fold').hidden = $('#move').hidden = finding() || looking();
  $('#to-before').disabled = state.selected <= 0;
  $('#to-after').disabled = state.selected >= LAST();
  $('#clear').hidden = Boolean(drill);
  $('#revert').hidden = reading || !repaired();
  const ahead = passed() && !looking() ? onward(chosen).find(isMain) : null;
  if (ahead && (narrow.matches || sideways.matches)) {
    ahead.setAttribute('aria-label', ahead.textContent);
    ahead.textContent = ahead.dataset.short ?? t('nextItem');
  }
  $('#ahead').replaceChildren(ahead ?? '');
  $('#check').hidden = Boolean(ahead) || guided() || Boolean(drill?.asking);
  $('#check').textContent = t(finding() ? 'drillHere' : looking() ? 'listedCorrect' : drill ? 'drillCheck' : 'check');
  $('#check').disabled = reading && !looking();
  $('#check').classList.toggle('main', isFull());
  placeAct();
  document.body.classList.toggle('listing', looking());
  if (looking()) document.body.style.setProperty('--score', $('.score-card').offsetHeight + 'px');
  $('#next').hidden = Boolean(ahead) || !guided();
  $('#next').textContent = t(isFull() ? 'finish' : narrow.matches || innerWidth <= 700 ? 'nextShort' : several || ex.own?.length > 1 ? 'nextNote' : 'next');
  $('#next').disabled = reading || Boolean(blocked()) || !(line()[state.selected] || isRest(state.selected));
  $('#rest').setAttribute('aria-pressed', isRest(state.selected) && !isGiven(state.selected));
  $('#rest').disabled = reading || !isFree(state.selected);
  $('#delete').disabled = reading || !(n || isRest(state.selected)) || isGiven(n ? activeBar() : state.selected);
  $$('[data-alter]').forEach((b) => (b.disabled = reading || !n || isGiven(activeBar())));
  $('#undo').disabled = reading || !state.undo.some((u) => u.mode === mode);
  $('#clear').disabled = reading || !hasOwnNotes();
  $('#voices').hidden = !ex.cantus;
  $$('[data-save]').forEach((b) => (b.disabled = finding() || (!reading && !drill && !hasOwnNotes())));
  $('#piano').hidden = !settings.piano || finding() || looking();
  $('#fold').textContent = t(settings.piano ? 'fold' : 'keyboard'); // the triangle comes from style.css
  $('#fold').setAttribute('aria-expanded', settings.piano);
  placeSpeed();
}

// The piano has the notes of the voice you are writing.
let keysOf = null;
function buildKeys() {
  const names = rangeAt(state.selected).map((n) => n.name);
  if (keysOf === names.join()) return;
  keysOf = names.join();
  buildPiano($('#piano'), names, (midi) => writeMidi(midi, false), ex.signature);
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
let finger = false; // the last press was a finger. In Safari the click itself doesn't say so.

function showTip(event, where) {
  if (!guided() || state.view !== 'mine' || isGiven(where.bar) || !where.onOwnStaff || !where.note || !inRange(where.note, where.bar)) {
    score.hover(0, null);
    tip.hidden = true;
    return;
  }
  const n = forGuided(where.bar, where.note);
  const base = lineFor(where.bar);
  const verdict = judge(mine(), base, where.bar, n), remarks = verdict.weak.filter(aboutNote);
  const from = base[before(where.bar)];
  const lowest = trio ? three.bassOf(chordOf(base.map((old, i) => (i === where.bar ? n : old)), where.bar)) : ex.cantus && under(where.bar);
  const fits = lowest && lowest !== n ? intervalName(interval(lowest, n)) : from ? moveName(from, n) : '';
  score.hover(where.bar, n, !verdict.allowed ? 'bad' : remarks.length ? 'look' : 'good');
  tip.textContent = verdict.allowed
    ? [pretty(n) + (fits && ': ' + fits), ...remarks.map((m) => (m.from !== undefined ? whereTo(m) : inBars(m)) + markText(m).title)].join('\n')
    : `${pretty(n)}: ${markText(verdict.reasons[0]).title}${verdict.reasons[0].bar > where.bar && !trio ? ` (${placeName(where.bar + 1).toLowerCase()})` : ''}`;
  tip.className = !verdict.allowed ? 'bad' : remarks.length ? 'look' : '';
  tip.hidden = false;
  const card = box.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(event.clientX - card.left + 14, card.width - tip.offsetWidth - 8) + 'px';
  tip.style.top = event.clientY - card.top - 6 - tip.offsetHeight + 'px';
}

box.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') {
    const where = score.locate(event);
    const possible = where.note && inRange(where.note, where.bar);
    // Outside guided mode only a plain grey note follows the mouse.
    if (guided()) showTip(event, where);
    else score.hover(where.bar, where.onOwnStaff && possible && state.view === 'mine' && !finding() && !isGiven(where.bar) ? where.note : null, 'plain');
    return;
  }
  if (!drag) return;
  const steps = Math.round((drag.y - event.clientY) / 12); // 12 pixels of finger for each step
  const step = Math.max(rangeAt(drag.bar)[0].step, Math.min(rangeAt(drag.bar)[1].step, drag.note.step + steps));
  if (step === drag.step) return;
  drag.step = step;
  drag.moved = true;
  score.hover(drag.bar, onStaff(step), 'plain');
});

box.addEventListener('pointerleave', () => {
  score.hover(0, null);
  tip.hidden = true;
});

// Touch: a vertical drag on a note moves it. A tap is handled by "click" below.
box.addEventListener('pointerdown', (event) => {
  finger = event.pointerType === 'touch';
  if (event.pointerType === 'mouse' || state.view !== 'mine' || finding()) return;
  const { bar } = score.locate(event);
  const n = isGiven(bar) ? null : line()[bar];
  drag = n ? { bar, note: n, y: event.clientY, step: n.step, moved: false } : null;
  if (drag) box.setPointerCapture(event.pointerId);
});
let justDragged = false;
box.addEventListener('pointerup', () => {
  if (drag?.moved) {
    justDragged = true;
    setTimeout(() => (justDragged = false), 50);
    write(forGuided(drag.bar, onStaff(drag.step)), { bar: drag.bar });
  }
  drag = null;
});
box.addEventListener('pointercancel', () => {
  drag = null;
  score.hover(0, null);
});

box.addEventListener('click', (event) => {
  if (justDragged) return;
  if (event.target.closest('.play-here')) return startPlaying(playFrom());
  const { bar: at, note: n, onOwnStaff } = score.locate(event);
  const bar = wholeBar() && !trio ? barStart(at) : at;
  state.showResult = false;
  const place = !finger && state.view === 'mine' && !finding() && !isGiven(bar) && onOwnStaff && n && inRange(n, bar);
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
  if (b.dataset.mode === mode) return;
  stopPlaying();
  dropBlocked();
  mode = b.dataset.mode;
  if (step === 'more') {
    settings.mode = mode;
    saveSettings();
  }
  notify('');
  Object.assign(state, { result: null, view: 'mine' });
  showTop(false);
  openFirstEmpty();
}));
$$('#views button').forEach((b) => (b.onclick = () => {
  stopPlaying();
  const { bar, at } = places()[state.selected];
  state.view = b.dataset.view;
  if (b.dataset.version) state.version = Number(b.dataset.version);
  state.showResult = state.view === 'mine';
  // The other line can have other places. Then you stay in the same bar.
  if (varied || ex.versions) state.selected = Math.max(0, places().findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= (looking() ? 0 : at))));
  if (looking()) state.selected = barStart(state.selected);
  state.selected = Math.min(state.selected, LAST());
  state.explain = state.selected;
  draw();
}));
$$('#voices button').forEach((b) => (b.onclick = () => {
  playVoice = b.dataset.voice;
  if (inTwo) { heard.clear(); ex.names.forEach((voice) => ['both', voice].includes(playVoice) && heard.add(voice)); }
  else if (switches && playVoice === 'both') switches.forEach((voice) => heard.add(voice));
  else if (switches && !heard.delete(playVoice)) heard.add(playVoice);
  if (switches && !heard.size) switches.forEach((voice) => heard.add(voice)); // silence is no choice
  drawControls();
  replay();
}));
$('#rest').onclick = writeRest;
$('#dot').onclick = setDot;
$('#tie').onclick = setTie;
$$('[data-size]').forEach((b) => (b.onclick = () => setLength(Number(b.dataset.size))));
$$('[data-alter]').forEach((b) => (b.onclick = () => alter(Number(b.dataset.alter))));
$('#delete').onclick = erase;
$('#undo').onclick = undo;
$('#clear').onclick = () => { clear(); $('#options').open = false; };
$$('[data-save]').forEach((b) => (b.onclick = () => { $('#options').open = false; saveAs(b.dataset.save); }));
$('#next').onclick = next;
$('#check').onclick = () => (finding() ? sayHere() : looking() ? $('[data-view=mine]').click() : runCheck());
$('#revert').onclick = revert;
$('#play').onclick = togglePlaying;

const showBpm = () => {
  $('#bpm-text').textContent = t('bpm', { bpm: quarters(settings.bpm, inChorale) });
  $('#bpm').setAttribute('aria-valuetext', $('#bpm-text').textContent);
};
$('#bpm').value = settings.bpm;
$('#bpm').oninput = (e) => { settings.bpm = Number(e.target.value); showBpm(); };
$('#bpm').onchange = () => { saveSettings(); replay(); };
$('#bpm').setAttribute('aria-label', t('tempo'));
showBpm();
$('#sound').value = settings.sound;
$('#sound').onchange = async (e) => {
  const worked = await chooseSound(settings, e.target.value);
  $('#sound').value = settings.sound;
  if (!worked) return notify(t('soundFailed'));
  saveSettings();
  if (state.playing === null) sound([state.explain]);
};
$('#hints').checked = settings.hints;
$('#hints').onchange = (e) => { settings.hints = e.target.checked; saveSettings(); draw(); };
$('#to-before').onclick = () => move(-1);
$('#to-after').onclick = () => move(1);
$('#fold').onclick = () => { settings.piano = !settings.piano; saveSettings(); drawControls(); };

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
    ArrowLeft: () => move(-1),
    ArrowRight: () => move(1),
    Backspace: erase, Delete: erase,
    '+': () => alter(1, true), '=': () => alter(1, true), '#': () => alter(1, true),
    '-': () => alter(-1, true),
    ...(trio && { v: () => selectVoice() }), // the same bar in your next voice
    ...(mixed && { 1: () => setLength(8), 0: writeRest, '.': setDot, t: setTie }),
    ...(mixed && { 2: () => setLength(4), 4: () => setLength(2), 8: () => setLength(1) }),
  };
  if (!onButton) {
    actions[' '] = () => (e.shiftKey && state.playing === null ? startPlaying(playFrom()) : togglePlaying());
    actions.Enter = () => (guided() ? !$('#next').disabled && next() : !finding() ? runCheck() : !drill.asking && sayHere());
  }
  const action = actions[e.key] ?? (/^[a-g]$/i.test(e.key) ? () => writeLetter(e.key.toUpperCase()) : null);
  if (!action || (state.view !== 'mine' && !['ArrowLeft', 'ArrowRight', ' '].includes(e.key))) return;
  e.preventDefault();
  action();
});
// After a click on a button, Enter and Space belong to the exercise again. A menu or a text field keeps the focus while
// you use it: without it an iPhone closes the list or the keyboard at once. A menu gives it back when you have chosen.
let pressed = false; // chosen with the mouse or a finger, not with the keys
addEventListener('pointerdown', () => (pressed = true), true);
addEventListener('keydown', () => (pressed = false), true);
document.addEventListener('click', (e) => {
  const field = document.activeElement?.matches('select, textarea, input:not([type=checkbox], [type=range])');
  if (e.detail > 0 && !field && e.target.closest('button, input, summary, label')) document.activeElement?.blur();
});
document.addEventListener('change', (e) => { if (pressed && e.target.matches('select')) e.target.blur(); });

// The button for the next step stands under the score, beside Options. On a phone it stands beside the piano, near the thumb,
// and sideways that is also next to the score. Upright without a piano it goes up to the score again.
function placeAct() {
  const alone = finding() || looking(); // nothing to write, so no piano
  const [parent, before] = sideways.matches || (narrow.matches && !alone) ? [$('.edit'), null] : [$('.go'), $('#options')];
  if ($('#act').parentElement !== parent) parent.insertBefore($('#act'), before);
  $('.input-bar').classList.toggle('bare', alone && !sideways.matches);
}

// ♭ ♮ ♯, delete, undo and Clear sit beside Options. On a phone they sit at the bottom, near the thumb.
// Sideways Clear moves into Options, and the speed too where it doesn't fit, so that all buttons stand in one row.
function placeTools() {
  nameSwitches();
  if (narrow.matches) $('.edit').prepend($('#tools'));
  else $('.transport .spacer').after($('#tools'));
  // Three voices have more buttons, so upright the speed goes there too.
  if (sideways.matches) placeSpeed();
  else if (narrow.matches && (trio || ex.swapped)) $('#options .menu').prepend($('.tempo'));
  else $('#voices').after($('.tempo'));
  // The sound stands beside the speed. On a phone there is no room for it, so there it is in Options.
  if (sideways.matches || narrow.matches) $('#options .menu').prepend(...$$('#options .tempo'), $('#sound-label'));
  else $('.tempo').after($('#sound-label'));
  if (sideways.matches || narrow.matches) $('#options .menu').append($('#clear')); // on a phone there is no room for it
  else $('#tools').append($('#clear'));
  showTop(false);
}
// Sideways the speed stands beside Options when the other buttons leave room for it. Otherwise it is the first thing in Options.
function placeSpeed() {
  const row = $('.transport'), speed = $('.tempo');
  if (!sideways.matches || document.body.classList.contains('top-open')) return;
  const widths = [...row.children].filter((part) => part !== speed && part.offsetWidth && !part.matches('.spacer')).map((part) => part.getBoundingClientRect().width);
  const gap = parseFloat(getComputedStyle(row).columnGap);
  const free = row.clientWidth - widths.reduce((sum, width) => sum + width + gap, gap); // one gap more, for the spacer
  const fits = free >= 142; // its least width in css/style.css, and a little for rounding
  if (fits !== (speed.parentElement === row)) (fits ? $('.go').before(speed) : $('#options .menu').prepend(speed));
}
// Sideways the top of the page (menu, steps, title and modes) comes in place of the exercise when you ask for it.
function showTop(open) {
  document.body.classList.toggle('top-open', open);
  $('#show-top').setAttribute('aria-expanded', open);
  placeSpeed();
}
$('#show-top').onclick = () => showTop(!document.body.classList.contains('top-open'));
for (const query of [narrow, sideways]) query.addEventListener('change', () => { placeTools(); drawControls(); });
placeTools();

// The two menus close with Escape or a click anywhere else.
document.addEventListener('click', (e) => $$('.popup').forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.popup').forEach((menu) => (menu.open = false)); });

// ------------------------------------------------------- where it is from

// "Bb major" -> "B♭ major"
const nameOfKey = (key) => key.replace(/^([A-G])b/, '$1♭').replace('#', '♯');
function sourceOf(e) {
  if (ex.melody) return e.blank === 'all' ? '' : t('melodySource');
  if (drill?.list) return t('listedSource', drill);
  if (inChorale) return t(drill ? 'choraleDrillSource' : 'choraleSource', piece()) + (piece().from ? ' ' + t('movedFrom', { key: nameOfKey(piece().from) }) : '');
  if (inTwo) return t((ex.correctedBy ? 'correctedSource' : drill ? 'imitationDrillSource' : 'answerBy') + (ex.book && !ex.correctedBy ? 'In' : ''), ex);
  if (drill && ex.swap) return t(ex.book ? 'imitationDrillSourceIn' : 'imitationDrillSource', { answerBy: ex.answerBy, book: ex.book, page: ex.page });
  if (e.answerBy) return t(e.book ? 'answerByIn' : 'answerBy', e);
  if (drill?.lineBy) return t('drillBy', drill);
  if (e.mine) return t('mineSource');
  if (e.by) return t(e.given ? 'melodyGiven' : e.from ? 'melodyByFrom' : 'melodyBy', e);
  if (bellermann.includes(e)) return t('bellermannSource', { page: e.page });
  if (drill?.page) return t('drillPupilPage', { page: drill.page });
  return t(!drill ? 'exerciseSource' : drill.group === 'pupil' ? 'drillPupilSource' : 'drillSource', { figure: drill?.figure ?? ex.figure });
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

// ------------------------------------------------------------------ start

function openFirstEmpty() {
  state.selected = state.explain = emptyPlaces()[0] ?? 0;
  takeLength();
  draw();
  score.center(state.selected);
}

await startPage(ui, () => drawScore());
if ((ex.answerBy || drill?.lineBy) && !ex.versions) $('[data-view=fux]').textContent = ex.answerBy ?? t('drillCorrected');
$('#title').textContent = titleOf(chosen);
document.title = titleOfPage(chosen);
drawPath(chosen);
$('#source').textContent = sourceOf(chosen);
if (switches) $('[data-voice=both]').textContent = t('all');
if (drill?.list) $('[data-view=draft]').textContent = t('mistakes');
drawPlay();
openFirstEmpty();
// On a small screen the bar with the piano would cover the lower staff.
function showStaves() {
  if (sideways.matches) return; // there it always fits
  const bar = $('.input-bar');
  const hidden = $(inFour ? '.transport' : '.score-card').getBoundingClientRect().bottom + 8 - (bar.offsetHeight ? bar.getBoundingClientRect().top : innerHeight);
  // What to write comes before the lower staff: see drawControls.
  const top = narrow.matches && $('#mode-help.task') ? $('#mode-help') : $('.score-card');
  if (hidden > 0) scrollBy(0, Math.min(hidden, top.getBoundingClientRect().top - (top.id ? 8 : 0)));
}
showStaves();
let resizing, turned = false;
sideways.addEventListener('change', () => (turned = true));
addEventListener('resize', () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => {
    placeSpeed();
    drawScore();
    if (turned) { score.center(state.selected); showStaves(); }
    turned = false;
  }, 100);
});
// Sideways the score fills the height that is left. That changes when the piano folds.
new ResizeObserver(() => sideways.matches && box.clientHeight && drawScore()).observe(box);
if (settings.midi && midiSupported()) startMidi();
