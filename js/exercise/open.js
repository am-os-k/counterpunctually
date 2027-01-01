// The exercise that is open: which one it is, its places and lines, what is stored of it and what is going on now. All the other parts of the
// exercise page read this; it knows nothing of the screen or the sound.

import { inKey, note } from '../music.js';
import * as species1 from '../species1.js';
import * as shorter from '../shorter.js';
import * as florid from '../florid.js';
import * as three from '../trio.js';
import * as three2 from '../trio2.js';
import * as three3 from '../trio3.js';
import * as three4 from '../trio4.js';
import * as three5 from '../trio5.js';
import * as four from '../quartet.js';
import * as four2 from '../quartet2.js';
import * as free from '../free.js';
import * as freeVoiced from '../free-voices.js';
import * as imitation from '../imitation.js';
import * as harmony from '../harmony.js';
import * as melody from '../melody.js';
import { tiesOf, REST, withCuts, cutsOf } from '../rhythm.js';
import { makeDrill, allFound, asFinished } from '../drills.js';
import { settings } from '../settings.js';
import { speedOf, groupOf } from '../tempo.js';
import { store, isDrill } from '../page.js';
import { inOrder, openItem, byFux, ui, t, stepOf } from '../content.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

// The address says what to open. Without one, the last exercise opens again.
const isExercise = (e) => !e.quiz && !e.reading; // those have their own pages
const here = inOrder.filter(isExercise);
export const chosen = await openItem(isExercise, here.find((e) => e.id === store.get('last', '')) ?? here[0]);

export const drill = isDrill(chosen) ? makeDrill(chosen, byFux) : null;
// A piece of your own without a cantus firmus grows while you write, and then this changes. See "A piece that grows" below.
const growing = chosen.imitation ? freeVoiced : free; // the rules for that
export let ex = drill ? drill.ex : chosen.open ? growing.makeExercise(chosen) : chosen.notes || chosen.blank ? melody.makeMelody(chosen) : (chosen.figures ? harmony : chosen.imitation ? imitation : chosen.voices ? three : chosen.species === 5 ? florid : chosen.species >= 2 ? shorter : species1).makeExercise(chosen);
export const inFour = ex.names === three.FOUR;
// Imitation and fugues: two, three or four voices that all have a rhythm of their own. For the screen that is a third kind of exercise in more voices.
export const freeVoices = Boolean(ex.imitation);
export const isOpen = Boolean(ex.open);
const onlyTwo = (freeVoices || isOpen) && ex.names.length === 2;
// A line of a chorale over a figured bass. The voices have a note on each beat, and a bar has three or four of them.
export const inChorale = Boolean(ex.harmony);
export const voiceNames = inFour ? ui.fourVoiceNames : onlyTwo ? [ui.voiceNames[0], ui.voiceNames[2]] : ui.voiceNames;
export const threeRules = isOpen ? growing : freeVoices ? imitation : inChorale ? harmony : [...(inFour ? [four, four2] : [three, three2]), three3, three4, three5][ex.trio - 1];
// A melody by itself and each species have their own rules.
export const { check, judge, openNotes, openAt, candidates } = ex.melody ? melody : ex.trio ? threeRules : ex.species === 5 ? florid : ex.species >= 2 ? shorter : species1;
// The note on this line or space, as the key signature has it.
export const onStaff = (step) => inKey(ex.signature, step);
export const { trio } = ex; // the species in three or four voices, where several can be yours. Then the line has one of them after the other: see trio.js
// The voices that you switch on and off one by one, from the top staff down. Two voices, also in imitation, have both/upper/lower instead.
export const switches = ex.swapped ? (ex.above ? ['own', 'cantus', 'swapped'] : ['swapped', 'cantus', 'own']) : trio && !onlyTwo ? ex.names : null;
ex.clefs = { line: melody.bestClef(ex.answer?.filter(Boolean) ?? ex.range?.map(note) ?? []), cantus: ex.cantus && melody.bestClef(ex.cantus) };

// ------------------------------------------------------------------ the places

// The places for notes. In first species that is one for each bar, so there "bar" can mean both.
// With more notes in a bar, a "bar" in the state, in a mark and in these functions is a place in the line.
export const mixed = ex.species === 5 || trio === 5; // here you choose the length of each note, so the places change with the line
const fixedPlaces = ex.slots ?? (ex.cantus ?? ex.answer ?? Array(ex.bars).fill(null)).map((_, bar) => ({ bar, at: 0, length: 1 }));
export const several = fixedPlaces.some((s) => s.length < 1);
// Which speed this exercise shares, see js/tempo.js. Where you choose the length of each note, it is that of fifth species.
export const speed = speedOf(inChorale ? 'chorale' : mixed ? 'quarter' : groupOf(fixedPlaces));
export const rhythms = {}; // for each mode the places of its line, when they can change
export const myPlaces = () => (mixed ? rhythms[mode] : isOpen ? ex.slots : fixedPlaces);
export const varied = mixed || Boolean(ex.answerSlots); // the lines you can look at don't all have the same places
// The version by Bach that you look at, when there are several, or your own exercise.
export const piece = () => (ex.versions && state.view === 'fux' ? ex.versions[state.version] : ex);
export const places = () => (piece() !== ex ? piece().slots : varied && state.view === 'fux' ? ex.answerSlots ?? ex.slots : mixed && state.view === 'draft' ? drill.slots : myPlaces());
export const LAST = () => places().length - 1;
export const barOf = (i) => places()[i].bar + (ex.begin ? 0 : 1); // the number printed above the score. An upbeat is bar 0
export const barName = (bar) => t(bar ? 'bar' : 'upbeat', { bar });
export const under = (i) => (isOpen && !onlyTwo ? three.bassOf(chordOf(shownLine(), i)) : inChorale ? chordOf(shownLine(), i)[3] : onlyTwo ? chordOf(shownLine(), i)[1 - places()[i].voice] : freeVoices ? imitation.lowestOf(chordOf(shownLine(), i)) : ex.cantus[places()[i].bar]);
// The place of the note before this one in the same voice. The first note of a voice has none.
export const before = (i) => (trio && Object.values(shown().starts).includes(i) ? -1 : i - 1);
// The exercise as the rules want it: with the places as they are now, and the length of the note you will write.
const laid = (slots, of = ex) => (trio ? three.withPlaces(of, slots) : { ...of, slots });
export const mine = () => (mixed ? { ...laid(myPlaces()), size: state.size } : ex);
export const shown = () => (piece() !== ex ? piece() : varied ? laid(places()) : ex);
// Can you choose how long the note in this place is? Not in the last bar, and in three voices only in the voice that moves.
export const isFree = (i) => mixed && (trio ? (freeVoices ? !isGiven(i) : places()[i].voice === ex.moving) && barOf(i) < ex.cantus.length : i < LAST());
// In fourth and fifth species the same note again after the bar line is a note held over.
export const tied = (l, i) => (trio ? Boolean(threeRules.isHeld?.(shown(), l, i)) : mixed ? tiesOf(places(), l)[i] : ex.species === 4 && shorter.isTie(places(), l, i));
// The three notes that sound at this place. While one voice still rests, the moment it comes in counts.
const atOf = (i) => places()[i].at || (places()[i].bar === 0 && ex.moving >= 0 ? shown().tracks[ex.moving][0].at : 0);
export const chordOf = (l, i) => (freeVoices || inChorale ? threeRules : three).chordAt(shown(), l, places()[i].bar, atOf(i));
export function placeName(i) {
  const { at, length, voice } = places()[i];
  if (inChorale) return t(!barOf(i) ? 'upbeatVoice' : (at * 4) % 1 ? 'barVoiceBeatHalf' : 'barVoiceBeat', { bar: barOf(i), voice: voiceNames[voice], beat: Math.floor(at * 4) + 1 });
  if (trio && isFree(i)) return t((at * 8) % 2 ? 'barVoiceBeatHalf' : 'barVoiceBeat', { bar: barOf(i), voice: voiceNames[voice], beat: Math.floor(at * 4) + 1 });
  if (trio) return t(length === 1 ? 'barVoice' : length < 0.5 ? 'barVoiceNote' : at ? 'barVoiceSecond' : 'barVoiceFirst', { bar: barOf(i), voice: voiceNames[voice], note: at / length + 1 });
  if (mixed && i < LAST()) return t((at * 8) % 2 ? 'barBeatHalf' : 'barBeat', { bar: barOf(i), beat: Math.floor(at * 4) + 1 });
  return t(length === 1 ? 'bar' : length < 0.5 ? 'barNote' : at ? 'barSecond' : 'barFirst', { bar: barOf(i), note: at / length + 1 });
}
export const isGiven = (bar) => (freeVoices ? imitation.isGiven(ex, places()[bar]) : Boolean(ex.given?.[bar])); // written by Fux, not by you
export const isCopied = (i) => freeVoices && imitation.isCopied(ex, places()[i]); // in a canon, the voice that follows by itself
export const isRest = (i) => Boolean(places()[i]?.rest);
export const isFull = () => line().every((n, i) => n || isRest(i));
// The lowest and highest note on offer, in three voices for the voice you are writing.
export const rangeAt = (i) => (trio ? piece().ranges[places()[i].voice] : ex.range).map(note);
export const inRange = (n, i) => rangeAt(i)[0].step <= n.step && n.step <= rangeAt(i)[1].step;

// -------------------------------------------------------------- what is stored

// Practice gives help, the test gives none. In further practice you choose.
export const { id: step, about: stepAbout, items: stepItems } = stepOf(chosen);
export const MODES = { practice: ['guided', 'practice'], test: ['test'] }[step] ?? ['guided', 'practice', 'test'];
export let mode = drill ? 'drill' : chosen.piece && MODES.includes(chosen.opens) ? chosen.opens : step === 'practice' ? chosen.opens ?? 'guided' : step === 'test' ? 'test' : settings.mode;
export function setMode(name) {
  mode = name;
  if (isOpen) ex = grown[mode];
}

export const florids = freeVoices ? imitation : trio ? three5 : florid; // where lines with mixed lengths are stored and written
const LENGTH = mixed ? florids.cellsOf(ex) : fixedPlaces.length; // of a line as it is stored
export const emptyLine = () => Array.from({ length: isOpen && !mixed ? ex.slots.length : LENGTH }, (_, i) => ex.given?.[i] ?? null);
// With mixed lengths a stored line is a row of eighth notes. Here it gets its notes and its places.
export function unpack(mode, stored) {
  if (!mixed) return (lines[mode] = stored);
  ({ slots: rhythms[mode], line: lines[mode] } = florids.fromRow(exOf(mode), stored));
}
// A line that comes in later than its first place has rests until then.
export const waits = (row, of = ex) => (mixed ? florids.waits(of, row) : row);
export const pack = (mode, line) => (mixed ? florids.toRow(laid(rhythms[mode], exOf(mode)), line) : line);
// The stored names, with ex.given in their places, become notes again.
const fromNames = (names) => names.map((n, i) => (isOpen ? null : ex.given?.[i]) ?? (n === REST.name ? REST : n ? note(n) : null));
// Where the notes of a line begin and end, and which are held over.
const shapeOf = (slots, line) => JSON.stringify([slots, tiesOf(slots, line)]);

// ---------------------------------------------------------- a piece that grows

// Without a cantus firmus each mode has a piece of its own length, so "ex" is the one of this mode. "ended" is stored among the cuts,
// because everything beside them is taken for notes.
const grown = {};
const exOf = (mode) => grown[mode] ?? ex;
export const isEnded = () => !isOpen || Boolean(ex.ended);
export const barsWritten = () => growing.written(laid(myPlaces()), line());
// The piece as it would be with this many bars, and as it is now.
export const pieceWith = (bars, ended) => growing.resized(laid(myPlaces()), line(), bars, ended);
export const pieceNow = () => ({ ex: laid(myPlaces()), line: line() });
export function takePiece({ ex: next, line }) {
  const { voice, bar, at } = myPlaces()[Math.min(state.selected, myPlaces().length - 1)];
  ex = grown[mode] = next;
  if (mixed) rhythms[mode] = next.slots;
  lines[mode] = line;
  const here = (last) => next.slots.findLastIndex((s) => s.voice === voice && (s.bar < last || (s.bar === last && s.at <= at)));
  state.selected = state.explain = Math.max(0, here(Math.min(bar, next.cantus.length - 1)));
}
export const barsNeeded = (count = 0) => (freeVoices ? freeVoiced.barsFor(ex, count) : free.barsFor(count));
// In a canon the copy has to come in before the piece can end.
export const shortest = () => (ex.canon ? freeVoiced.shortest(ex) : 3);
export const setPiece = (before) => (ex = grown[mode] = before);
// Two empty bars wait behind your last note. Only when you write in the last one of them a bar comes behind it first.
export function keepRoom(writing = false) {
  if (isEnded() || state.view !== 'mine') return;
  const bars = Math.max(barsNeeded(barsWritten()), myPlaces()[state.selected].bar + (writing ? 2 : 1));
  if (bars !== ex.cantus.length) takePiece(pieceWith(bars, false));
}

const saved = store.get('lines.' + ex.id, {});
export const lines = {}; // one separate line for each mode
for (const mode of ['guided', 'practice', 'test']) {
  const names = saved[mode] ?? chosen.written?.[mode], { cuts } = (saved[mode] ? saved : chosen.written) ?? {}; // a piece from "Your work" brings its notes along
  const bars = isOpen && Array.isArray(names) && growing.barsOf(ex, names.length);
  if (isOpen) grown[mode] = growing.makeExercise({ ...chosen, ...(bars && { bars, ended: Boolean(cuts?.ended?.[mode]) }) });
  unpack(mode, Array.isArray(names) && (isOpen ? bars : names.length === LENGTH) ? waits(withCuts(fromNames(names), cuts?.[mode]), exOf(mode)) : emptyLine());
}
if (isOpen) ex = grown[mode];
// A drill starts afresh until you have repaired it. From then on your repair is kept.
const kept = Boolean(drill) && Array.isArray(saved.drill) && saved.drill.length === LENGTH;
export function lineWithMistakes() {
  lines.drill = [...drill.draft];
  rhythms.drill = drill.slots;
}
if (kept) unpack('drill', waits(withCuts(fromNames(saved.drill), saved.cuts?.drill)));
else if (drill) lineWithMistakes();
// While you work on a drill again, the repair that is stored stays as it is.
export function saveLines() {
  if (!drill) storeLines(Object.keys(lines));
}
export const saveRepair = () => storeLines(['drill']);
function storeLines(modes) {
  const { cuts, ...names } = asStored(modes);
  store.set('lines.' + ex.id, Object.keys(cuts).length ? { ...names, cuts } : names);
}
// The names of the notes in these modes, and how mixed lengths are divided.
export function asStored(modes) {
  const names = {}, cuts = {};
  const refused = blocked();
  for (const each of modes) {
    const kept = lines[each].map((n, i) => (n && !(each === mode && i === state.selected && refused) ? n : null)), row = pack(each, kept);
    names[each] = row.map((n) => n?.name ?? null);
    if (grown[each]?.ended) cuts.ended = { ...cuts.ended, [each]: true };
    if (!mixed) continue;
    // Only when the names alone would give other notes, for instance two quarters of the same pitch in place of a half.
    const plain = florids.fromRow(exOf(each), waits(fromNames(names[each]), exOf(each)));
    if (shapeOf(plain.slots, plain.line) !== shapeOf(rhythms[each], kept)) cuts[each] = cutsOf(row);
  }
  return { ...names, cuts };
}

// ------------------------------------------------------------ what is going on

export const state = {
  selected: 0, // the bar you are writing in
  moment: null, // a moment in a voice that isn't yours, which you clicked on: { selected, slot }. It counts until you go to another place
  explain: 0, // the bar the panel talks about
  result: null, // the outcome of Check
  view: 'mine', // or 'fux', or 'draft': the line with the mistakes in it
  version: 0, // which one by Bach, when there are several
  playing: null, // the bar being played
  paused: null, // { at, loopFrom } after a pause: the next play goes on from there
  undo: [],
  solved: false, // finished, now or before: the teacher's line stays at hand
  lost: false, // repaired before repairs were kept, so yours isn't there
  playVoice: 'both', // with two voices: which of them you hear, or both
  size: 4, // with mixed lengths: the length of the next note, in eighth notes
};
// An exercise that you finished before still offers the old answer.
if (!drill) state.solved = Boolean(store.get('done.' + ex.id, false));
// A drill that you finished opens as you left it.
if (drill) {
  const done = Boolean(store.get('done.' + ex.id, false));
  if (kept || done) {
    asFinished(drill, !done);
    state.solved = true;
    if (kept) state.result = { mistakes: drill.mistakesIn(lines.drill, rhythms.drill), weak: [] };
    else Object.assign(state, { lost: true, view: 'draft' });
  }
}
// What the buttons in the panel and the keys of the piano do. writing.js fills this in, so that the drawing doesn't need the writing.
export const act = {};
export const line = () => lines[mode];
export const shownLine = () => ({ fux: piece().answer, draft: drill?.draft })[state.view] ?? line();
export const guided = () => mode === 'guided';
export const finding = () => Boolean(drill) && !allFound(drill); // still looking for the mistakes
export const looking = () => Boolean(drill?.list) && state.view === 'draft' && !state.lost; // reading the list of mistakes that comes with a faulty line
export const wholeBar = () => finding() || looking(); // there your answer is a bar, not a note
export const openTest = () => mode === 'test' && !state.result && state.view === 'mine';

export const passed = () => Boolean(state.result) && !state.result.mistakes.length;
// While you repair a line: is it still the one with the mistakes?
export const repaired = () => Boolean(drill) && !finding() && (line().some((n, i) => n?.name !== drill.draft[i]?.name) || line().length !== drill.draft.length || (mixed && shapeOf(rhythms[mode], line()) !== shapeOf(drill.slots, drill.draft)));

// In guided mode: the reasons why the note in the selected bar can't stay, or null.
export function blocked() {
  const n = lines.guided[state.selected];
  if (!guided() || !n) return null;
  const verdict = judge(mine(), lines.guided, state.selected, n);
  return verdict.allowed ? null : verdict.reasons;
}

// The voices you hear, with three staves or more. Each one can be switched on and off.
// With voices that can be swapped you begin with the line as you write it: both versions at once run in octaves.
export const heard = new Set(ex.swapped ? ['own', 'cantus'] : ex.names);

// The same two conditions as in css/style.css: a phone held upright, and one held sideways.
export const narrow = matchMedia('(max-width: 500px), (max-width: 700px) and (min-height: 501px)');
export const sideways = matchMedia('(min-width: 501px) and (max-height: 500px)');
