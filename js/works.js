// "Your work": the melodies and pieces that you wrote yourself, from the first note to the last.
//
// Each is stored under "work.<id>":
//   { kind, item, made, name, final, bars, position, cantus, line, modes, finished }
// kind: "cantus" for a melody by itself, or 1 for first species. A new kind goes into KINDS, and into exercisesOf.
// item: the page or exercise of the course where it began. final: the last note of the mode. bars: how many.
// position: the second voice is "above" or "below" the cantus firmus.
// cantus, line: the notes of each voice as they were when they had no mistake, or null. What you change after that is under
// "lines." like in every exercise, and comes here when it is right again.
// modes: with or without help, for each voice. made, finished: when, in milliseconds.
//
// The app opens a piece as an exercise like any other: "piece-<id>-cantus" for the melody and "piece-<id>" for the second voice.

import { store, allEntries } from './store.js';
import { note } from './music.js';

const START = 'work.';
const KINDS = ['cantus', 1];
const HOME = { D: 'D4', E: 'E4', F: 'F4', G: 'G3', A: 'A3', C: 'C4' }; // where a new melody has its home note
export const MODES = Object.keys(HOME);
export const LENGTHS = [8, 9, 10, 11, 12, 13, 14];

const areNotes = (names, count) => Array.isArray(names) && names.length === count && names.every((name) => /^[A-G][#b]?\d$/.test(name));
// Only what this version can show. A newer one may have more kinds: those stay stored and synced.
const isWork = (w) => Boolean(w) && KINDS.includes(w.kind) && typeof w.item === 'string' && w.final in HOME && w.bars >= 3 && w.bars <= 99
  && (w.kind === 'cantus' || ['above', 'below'].includes(w.position)) && [w.cantus, w.line].every((names) => names == null || areNotes(names, w.bars));

export const isFinished = (w) => Boolean(w.kind === 'cantus' ? w.cantus : w.cantus && w.line);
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
export function beginWork({ kind, item, final, bars, position, cantus = null }) {
  const made = Date.now(), id = 'p' + made.toString(36);
  saveWork({ id, kind, item, made, final, bars, position, cantus, line: null });
  return id;
}
// The address of the voice that is still to be written, or of the last one.
export const partToWrite = (w) => `piece-${w.id}${w.kind === 'cantus' || !w.cantus ? '-cantus' : ''}`;

// ------------------------------------------------------------- as exercises

// What is on offer for a melody: from the G below, or a little under the home note, up to a tenth above it.
function rangeOf(home, notes) {
  const steps = [note(home), ...(notes ?? []).map(note)].map((n) => n.step), low = note(home).step;
  const nameAt = (step) => 'CDEFGAB'[step % 7] + Math.floor(step / 7);
  return [nameAt(Math.min(note('G3').step, low - 2, ...steps)), nameAt(Math.max(low + 9, ...steps))];
}

export function exercisesOf(w) {
  const both = { mine: true, piece: w.id, item: w.item, final: w.final, name: w.name };
  const help = (voice) => ({ opens: w.modes?.[voice], written: w[voice] ? { [w.modes?.[voice] ?? 'guided']: w[voice] } : undefined });
  const home = w.cantus?.at(-1) ?? HOME[w.final], id = 'piece-' + w.id;
  return [
    { ...both, id: id + '-cantus', blank: 'all', home, bars: w.bars, range: rangeOf(home, w.cantus), ...help('cantus'), ...(w.kind !== 'cantus' && { next: id }) },
    ...(w.kind === 1 && w.cantus ? [{ ...both, id, position: w.position, cantus: w.cantus, ...help('line') }] : []),
  ];
}

// ------------------------------------------------------- when Check says yes

const same = (a, b) => a?.length === b?.length && a.every((name, i) => name === b[i]);

// One voice of a piece has no mistakes. With another cantus firmus the second voice has to be checked again.
export function finishPart(e, names, mode) {
  const w = workOf(e.piece), voice = e.blank ? 'cantus' : 'line';
  if (!w || same(w[voice], names)) return;
  const news = { ...w, [voice]: names, ...(voice === 'cantus' && { line: null }), modes: { ...w.modes, [voice]: mode } };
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
