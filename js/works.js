// "Your work": the melodies and pieces that you wrote yourself, from the first note to the last.
//
// Each is stored under "work.<id>":
//   { kind, item, made, name, final, bars, position, moving, cantus, line, cuts, modes, finished }
// kind: "cantus" for a melody by itself, or one of the KINDS in practice.js: 1 to 5 for the species in two voices, "trio" to
// "trio5" in three, "quartet" to "quartet5" in four. "imitation", "canon" and "fugue2" to "fugue4" are the ones in js/open-piece.js.
// item: the page or exercise of the course where it began. final: the last note of the mode. bars: how many.
// free: true for a piece without a cantus firmus. Then the line has all voices, from the top down, and bars is known when it is finished.
// leads, after, at: only for a canon: the voice that begins, how many eighth notes later the copy follows, and how many steps higher or lower.
// position: the second voice is "above" or "below" the cantus firmus. In more voices it is the voice that has the cantus firmus,
// and moving is the one with more than one note in a bar.
// cantus, line: the notes as they were when they had no mistake, or null. The line has all the other voices, one after the other,
// as in every exercise: see js/trio.js, and js/rhythm.js for fifth species and cuts. What you change after that is under
// "lines." like in every exercise, and comes here when it is right again.
// modes: with or without help, for the cantus and the line. made, finished: when, in milliseconds.
//
// The app opens a piece as an exercise like any other: "piece-<id>-cantus" for the melody and "piece-<id>" for the other voices.

import { store, allEntries } from './store.js';
import { note } from './music.js';
import { KINDS, placesFor, placesIn, movesIn, lineTo, voicesOf, speciesOf, freely, placesFreely, isImitation } from './practice.js';
import { OPEN } from './open-piece.js';

const START = 'work.';
const HOME = { D: 'D4', E: 'E4', F: 'F4', G: 'G3', A: 'A3', C: 'C4' }; // where a new melody has its home note
export const MODES = Object.keys(HOME);
// How long a new piece can be. With three or four voices a short one is enough.
export const lengthsFor = (kind) => Array.from({ length: KINDS[kind].names ? 9 : 7 }, (_, i) => i + (KINDS[kind].names ? 6 : 8));

const areNotes = (names, count) => Array.isArray(names) && names.length === count && names.every((name) => /^[A-G][#b]?\d$/.test(name));
// Only what this version can show. A newer one may have more kinds: those stay stored and synced.
const isWork = (w) => Boolean(w) && typeof w.item === 'string' && w.final in HOME && w.bars >= 3 && w.bars <= 99
  && (w.cantus == null || areNotes(w.cantus, w.bars)) && (w.kind === 'cantus' || (typeof w.kind !== 'object' && ((isImitation(w.kind) && w.free) || (Object.hasOwn(KINDS, w.kind) && w.kind !== 'swap')) && isLine(w)));
const isCanon = ({ kind, leads, after, at }) => voicesOf(kind).includes(leads) && OPEN[kind].after.includes(after) && Number.isInteger(at) && Math.abs(at) <= 7;
function isLine(w) {
  const { kind, bars, free, position, moving, line } = w;
  if (free) return (isImitation(kind) ? !OPEN[kind].at || isCanon(w) : speciesOf(kind) === 1 || voicesOf(kind).includes(moving)) && (line == null || areNotes(asNotes(kind, line), placesFreely(kind, bars)));
  const places = placesFor(kind);
  if (!places.includes(position) || (movesIn(kind) && (!places.includes(moving) || moving === position))) return false;
  if (line == null) return true;
  return areNotes(asNotes(kind, line), placesIn(kind, bars));
}
// Only in fifth species there can be rests ("r"), and nothing before the line comes in.
const asNotes = (kind, line) => (speciesOf(kind) === 5 && Array.isArray(line) ? line.map((name) => (name === null || name === 'r' ? 'C4' : name)) : line);

export const isFinished = (w) => Boolean(w.kind === 'cantus' ? w.cantus : (w.free || w.cantus) && w.line);
const timeOf = (w) => w.finished ?? w.made ?? 0;

// The newest first.
export const works = () => (typeof localStorage === 'undefined' ? [] : Object.entries(allEntries())
  .filter(([key, { value }]) => key.startsWith(START) && isWork(value))
  .map(([key, { value }]) => ({ ...value, id: key.slice(START.length) }))
  .sort((a, b) => timeOf(b) - timeOf(a)));
export const workOf = (id) => works().find((w) => w.id === id);
export const saveWork = ({ id, ...work }) => store.set(START + id, work);
export const removeWork = ({ id }) => store.remove(START + id); // its lines stay, for when you put it back

// A new piece. cantus: a melody that you wrote before, or nothing.
export function beginWork({ kind, item, final, bars = 3, free, position, moving, leads, after, at, cantus = null }) {
  const made = Date.now(), id = 'p' + made.toString(36);
  saveWork({ id, kind, item, made, final, bars, free, position, moving, leads, after, at, cantus, line: null });
  return id;
}
// The address of the voice that is still to be written, or of the last one.
export const partToWrite = (w) => `piece-${w.id}${w.kind === 'cantus' || !(w.cantus || w.free) ? '-cantus' : ''}`;

// ------------------------------------------------------------- as exercises

// What is on offer for a melody: from the G below, or a little under the home note, up to a tenth above it.
function rangeOf(home, notes) {
  const steps = [note(home), ...(notes ?? []).map(note)].map((n) => n.step), low = note(home).step;
  const nameAt = (step) => 'CDEFGAB'[step % 7] + Math.floor(step / 7);
  return [nameAt(Math.min(note('G3').step, low - 2, ...steps)), nameAt(Math.max(low + 9, ...steps))];
}

export function exercisesOf(w) {
  const both = { mine: true, piece: w.id, item: w.item, final: w.final, name: w.name };
  const help = (voice) => ({ opens: w.modes?.[voice], written: w[voice] ? { [w.modes?.[voice] ?? 'guided']: w[voice], cuts: { [w.modes?.[voice] ?? 'guided']: voice === 'line' ? w.cuts : undefined, ...(w.free && { ended: { [w.modes?.[voice] ?? 'guided']: true } }) } } : undefined });
  const home = w.cantus?.at(-1) ?? HOME[w.final], id = 'piece-' + w.id;
  if (w.free) return [{ ...both, id, ...freely(w.kind, w), ...help('line') }];
  return [
    { ...both, id: id + '-cantus', blank: 'all', home, bars: w.bars, range: rangeOf(home, w.cantus), ...help('cantus'), ...(w.kind !== 'cantus' && { next: id }) },
    ...(w.kind !== 'cantus' && w.cantus ? [{ ...both, id, ...lineTo(w.kind, w.cantus, w.position, w.moving), ...help('line') }] : []),
  ];
}

// ------------------------------------------------------- when Check says yes

const same = (a, b) => a?.length === b?.length && a.every((name, i) => name === b[i]);

// The cantus firmus or the other voices of a piece have no mistakes. With another cantus firmus the others have to be checked again.
// cuts: how a line of fifth species is divided, when its notes alone don't tell.
const barsOf = (kind, places) => Array.from({ length: 97 }, (_, i) => i + 3).find((bars) => placesFreely(kind, bars) === places);
export function finishPart(e, names, mode, cuts) {
  const w = workOf(e.piece), voice = e.blank ? 'cantus' : 'line';
  if (!w || (same(w[voice], names) && (voice === 'cantus' || w.cuts === cuts))) return;
  const bars = w.free ? barsOf(w.kind, names.length) : w.bars;
  const news = { ...w, bars, [voice]: names, ...(voice === 'cantus' ? { line: null, cuts: undefined } : { cuts }), modes: { ...w.modes, [voice]: mode } };
  saveWork({ ...news, ...(isFinished(news) && { finished: Date.now() }) });
}

// A whole melody from an exercise of the first subject. Written again with at least half of the notes the same, it is still
// the same melody and takes the place of the one before. Otherwise it is a new one.
export function keepMelody(item, names, mode, finished = Date.now()) {
  const own = works().filter((w) => w.kind === 'cantus' && w.item === item);
  if (own.some((w) => same(w.cantus, names))) return;
  const alike = own.find((w) => w.bars === names.length && 2 * w.cantus.filter((name, i) => name === names[i]).length >= names.length);
  if (alike) {
    store.remove(`lines.piece-${alike.id}-cantus`);
    return saveWork({ ...alike, cantus: names, modes: { cantus: mode }, finished });
  }
  const used = allEntries();
  let id = item;
  for (let n = 2; START + id in used; n++) id = `${item}-${n}`;
  saveWork({ id, kind: 'cantus', item, made: finished, final: names.at(-1)[0], bars: names.length, cantus: names, modes: { cantus: mode }, finished });
}

// Melodies that you finished before there was a "Your work" come in when you open it for the first time.
// passes(e, names): is it still without mistakes?
export function takeEarlier(melodies, passes) {
  const all = allEntries();
  for (const e of melodies) {
    const lines = all['lines.' + e.id];
    if (!all['done.' + e.id]?.value || START + e.id in all || !lines?.value) continue;
    const mode = ['test', 'practice', 'guided'].find((name) => areNotes(lines.value[name], e.notes.length) && passes(e, lines.value[name]));
    if (mode) keepMelody(e.id, lines.value[mode], mode, lines.changed || Date.now());
  }
}
