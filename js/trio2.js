// The rules of second species in three voices: one voice has two notes in a bar, the other two have one.
//
// It builds on trio.js. Each half of a bar has its own chord, and from one bar into the next the rules of first
// species hold. New are the dissonance in passing and the note that is held over at the close.
// The words are in content/en/trio2.json.

import { interval } from './music.js';
import { leapMark, sortMarks } from './melody.js';
import { isRaisedLeadingNote, motion } from './species1.js';
import { placeOf, chordAt, chordKind, barMarks, moveMarks, lineMarks, inOrder, candidates, fine, judgeWith } from './trio.js';

const lastBar = (ex) => ex.cantus.length - 1;
const CLASH = ['trioFourth', 'trioDissonance', 'trioClash'];
// The marks that say that the voice in halves makes a dissonance with one of the others.
const clashes = (ex, bar, chord, half) => barMarks(ex, bar, chord, half).filter((m) => CLASH.includes(m.id) && m.voices.includes(ex.halves) && !isCloseFifth(ex, bar, half, chord));
// At the close the leading note may be the lowest: then a diminished fifth stands above it (Fux, p. 96; Bellermann, p. 203).
const isCloseFifth = (ex, bar, half, chord) => half === 1 && bar === lastBar(ex) - 1 && ex.halves === 2 && chord.every(Boolean)
  && isRaisedLeadingNote(ex, chord[2]) && ['d5', 'm3'].every((label) => [0, 1].some((v) => interval(chord[2], chord[v]).label === label));

// Is this place the second half of a note that is held over the bar line?
export function isHeld(ex, line, i) {
  const slot = ex.slots[i];
  return slot.voice === ex.halves && slot.at === 0 && slot.bar > 0 && Boolean(line[i]) && line[i - 1]?.midi === line[i].midi && slot.length < 1;
}
// Is the note in the weak half of this bar a dissonance?
export const isPassing = (ex, bar, chord) => bar < lastBar(ex) && clashes(ex, bar, chord, 1).length > 0;

// ------------------------------------------------- one bar with its two halves

const comesAfterRest = (ex, bar) => bar === 0 && ex.tracks[ex.halves][0].at > 0;

// After a rest the first bar is judged by its second half. held: the note comes from the bar before, at the close.
const strongMarks = (ex, bar, strong, held) => (comesAfterRest(ex, bar) ? [] : barMarks(ex, bar, strong)
  .filter((m) => m.id !== 'trioClose' && !(held && CLASH.includes(m.id) && m.voices.includes(ex.halves))));

// In the weak half a unison is fine, and a dissonance too if it is in passing. That needs the notes around it: see intoMarks.
const weakMarks = (ex, bar, weak) => barMarks(ex, bar, weak, 1)
  .filter((m) => !['trioUnison', 'trioBare'].includes(m.id) && (comesAfterRest(ex, bar) || (m.voices.includes(ex.halves) && !CLASH.includes(m.id))))
  // In Phrygian Fux once closes without the step up to the home note (p. 97).
  .map((m) => (m.id === 'trioClose' && ex.final === 'E' ? { ...m, id: 'trioCloseE', level: 'weak' } : m));

// From the first note of the bar to the second.
function pairMarks(ex, bar, strong, weak, held) {
  const h = ex.halves, first = strong[h], second = weak[h];
  if (!first || !second) return [];
  const place = placeOf(ex, h, bar, 1);
  const marks = leapMarks(ex, h, first, second);
  if (first.midi === second.midi) marks.push({ id: 'repeated2', level: 'mistake', voices: [h] });
  if (held && clashes(ex, bar, strong, 0).length && (first.step - second.step !== 1 || clashes(ex, bar, weak, 1).length)) marks.push({ id: 'trioResolve', level: 'mistake', voices: [h] });
  return marks.map((m) => ({ bar: place, from: place - 1, places: [place, place - 1], ...m }));
}

export function insideMarks(ex, bar, strong, weak, held) {
  if (bar === lastBar(ex)) return barMarks(ex, bar, strong);
  // The third may come with the second note.
  const marks = strongMarks(ex, bar, strong, held).filter((m) => m.id !== 'trioBare' || !weak.every(Boolean) || chordKind(weak) === 'bare');
  const isNew = (m) => !marks.some((old) => old.id === m.id && String(old.voices) === String(m.voices));
  return [...marks, ...weakMarks(ex, bar, weak).filter(isNew), ...pairMarks(ex, bar, strong, weak, held)];
}

// The leaps and the raised notes of one voice, inside a bar. moveMarks does this from bar to bar.
function leapMarks(ex, voice, from, to) {
  const marks = [];
  const leap = leapMark(from, to);
  const id = { sixthDown: 'trioSixthDown', chromaticStep: 'trioChromatic' }[leap?.id];
  if (leap) marks.push({ id: id ?? leap.id, level: id ? 'weak' : leap.level, interval: leap.interval, voices: [voice] });
  if (isRaisedLeadingNote(ex, from) && to.midi !== from.midi + 1) marks.push({ id: 'leadingNoteUp', level: 'mistake', voices: [voice] });
  if (!ex.signature && from.alter === -1 && to.midi > from.midi) marks.push({ id: 'flatDown', level: 'weak', voices: [voice] });
  return marks;
}

// ------------------------------------------------------- from one bar into the next

// from: { strong, weak } of the bar before, to: the first chord of this one.
export const intoMarks = (ex, bar, from, to) => [...moveMarks(ex, bar, from.weak, to), ...lineIntoMarks(ex, bar, from, to)];

// The part of it that is about the voice in halves and the note it had before.
function lineIntoMarks(ex, bar, from, to, dissonant = isPassing(ex, bar - 1, from.weak)) {
  const h = ex.halves, marks = [];
  const [a, b, c] = [from.strong[h], from.weak[h], to[h]];
  if (!b || !c) return marks;
  const here = placeOf(ex, h, bar), closing = bar === lastBar(ex) - 1;
  const add = (id, level, places, more = {}) => marks.push({ id, level, bar: places[0], from: places.at(-1), places, voices: [h], ...more });

  if (b.midi === c.midi && (!closing || dissonant)) add('trioHeldEarly', 'mistake', [here, here - 1]);
  // A dissonance in the weak half only fills the space of a third.
  if (dissonant && a) {
    const { interval: iv, voices } = clashes(ex, bar - 1, from.weak, 1)[0];
    const [into, out] = [b.step - a.step, c.step - b.step];
    if (Math.abs(into) !== 1 || Math.abs(out) !== 1) add('trioPassLeap', 'mistake', [here - 1, here - 2, here], { interval: iv, voices, from: here - 2 });
    else if (into !== out) add('trioPassBack', 'mistake', [here - 1, here - 2, here], { interval: iv, voices, from: here - 2 });
  }
  // From one strong half to the next, unless a fourth or more lies between.
  if (a && b.midi !== c.midi && Math.abs(b.step - a.step) < 3) {
    for (const other of [0, 1, 2]) {
      if (other === h || !from.strong[other] || !to[other]) continue;
      const before = interval(from.strong[other], a), after = interval(to[other], c);
      const how = motion(from.strong[other], to[other], a, c);
      if (after.kind !== 'perfect' || before.kind !== 'perfect' || before.simple !== after.simple || !['similar', 'parallel'].includes(how)) continue;
      const saved = after.simple === 5 && Math.abs(b.step - a.step) === 2;
      add(saved ? 'trioThirdLeap' : 'trioBeats', saved ? 'weak' : 'mistake', [here, here - 1, here - 2], { interval: after, voices: [other, h].sort() });
    }
  }
  return marks;
}

// ------------------------------------------------------------ public parts

export const isHeldHere = (ex, bar, from, to) => bar === lastBar(ex) - 1 && Boolean(from?.[ex.halves]) && from[ex.halves].midi === to[ex.halves]?.midi;

export function check(ex, line) {
  const bars = ex.cantus.map((_, bar) => ({ strong: chordAt(ex, line, bar, 0), weak: chordAt(ex, line, bar, 1) }));
  const marks = bars.flatMap(({ strong, weak }, bar) => [
    ...insideMarks(ex, bar, strong, weak, isHeldHere(ex, bar, bars[bar - 1]?.weak, strong)),
    ...(bar ? intoMarks(ex, bar, bars[bar - 1], strong) : []),
  ]);
  const full = line.every(Boolean);
  if (full && !ex.part) marks.push(...lineMarks(ex, line));
  return inOrder(ex, sortMarks(marks, full));
}

// Everything that can stand in each bar by itself: { strong, weak } chords, worked out once for each exercise.
export function choicesOf(ex) {
  const h = ex.halves, last = lastBar(ex);
  const spread = (list, voice, place) => (place < 0 ? list : list.flatMap((chord) => candidates(ex, place).map((n) => chord.map((old, v) => (v === voice ? n : old)))));
  return ex.cantus.map((_, bar) => {
    let chords = [ex.voices.map((notes, v) => (ex.own.includes(v) ? null : notes[bar]))];
    for (const v of ex.own) if (v !== h) chords = spread(chords, v, placeOf(ex, v, bar));
    return chords.flatMap((base) => {
      const strongs = spread([base], h, placeOf(ex, h, bar, 0));
      if (bar === last) return strongs.filter((strong) => fine(barMarks(ex, bar, strong))).map((strong) => ({ strong, weak: strong, free: true }));
      const weaks = spread([base], h, placeOf(ex, h, bar, 1)).filter((weak) => fine(weakMarks(ex, bar, weak)));
      return strongs.flatMap((strong) => {
        // free: the first note can be a new one. In the last bar but one it can also be right only when it is held over.
        const free = fine(strongMarks(ex, bar, strong, false));
        const held = bar === last - 1 && fine(strongMarks(ex, bar, strong, true));
        return weaks.map((weak) => ({ strong, weak, free: free && fine(pairMarks(ex, bar, strong, weak, false)), held: held && fine(pairMarks(ex, bar, strong, weak, true)) }))
          .filter((c) => c.free || c.held);
      });
    });
  });
}

// The notes that can stand in this place, so that the rest can still be completed without a mistake.
// It goes through all choices for every bar, from both ends towards this place, and remembers what it found.
const memory = new WeakMap();
export function openAt(ex, line, i) {
  if (!memory.has(ex)) memory.set(ex, { choices: choicesOf(ex), moves: new Map(), passing: new Map(), found: new Map() });
  const { choices, moves, passing, found } = memory.get(ex);
  const key = i + ' ' + line.map((n) => n?.name).join(' ');
  if (found.has(key)) return found.get(key);

  const h = ex.halves, last = lastBar(ex), here = ex.slots[i].bar;
  const written = (chord, bar, half) => chord.every((n, v) => { const place = placeOf(ex, v, bar, half); return place < 0 || !line[place] || line[place].name === n.name; });
  const options = choices.map((list, bar) => list.filter(({ strong, weak }) => written(strong, bar, 0) && written(weak, bar, 1)));
  // Whether two chords can follow each other doesn't depend on the rest of the line, so that is kept.
  const canMove = (bar, from, to) => {
    if (!moves.has(from)) moves.set(from, new Map());
    const known = moves.get(from);
    if (!known.has(to)) known.set(to, fine(moveMarks(ex, bar, from, to)));
    return known.get(to);
  };
  const passes = (bar, chord) => {
    if (!passing.has(chord)) passing.set(chord, isPassing(ex, bar, chord));
    return passing.get(chord);
  };
  const joins = (bar, from, strong) => canMove(bar, from.weak, strong) && fine(lineIntoMarks(ex, bar, from, strong, passes(bar - 1, from.weak)));
  // Many choices for a bar begin with the same chord, so each of those chords is tried once.
  const firsts = (bar) => {
    const lists = new Map();
    for (const c of options[bar]) lists.set(c.strong, [...(lists.get(c.strong) ?? []), c]);
    return [...lists];
  };
  const kind = (bar, from, strong) => (isHeldHere(ex, bar, from.weak, strong) ? 'held' : 'free');
  for (let bar = 1; bar <= here; bar++) {
    options[bar] = firsts(bar).flatMap(([strong, list]) => {
      const can = { free: false, held: false };
      for (const from of options[bar - 1]) {
        const way = kind(bar, from, strong);
        if (!can[way] && joins(bar, from, strong)) can[way] = true;
        if (can.free && (can.held || bar !== last - 1)) break;
      }
      return list.filter((c) => (c.free && can.free) || (c.held && can.held));
    });
  }
  for (let bar = last - 1; bar >= here; bar--) {
    const next = firsts(bar + 1).map(([strong, list]) => ({ strong, free: list.some((c) => c.free), held: list.some((c) => c.held) }));
    options[bar] = options[bar].filter((from) => next.some((to) => to[kind(bar + 1, from, to.strong)] && joins(bar + 1, from, to.strong)));
  }
  const { voice, at } = ex.slots[i];
  const open = new Map(options[here].map(({ strong, weak }) => (at ? weak : strong)[voice]).map((n) => [n.name, n]));
  if (found.size > 200) found.clear();
  found.set(key, [...open.values()].sort((a, b) => a.midi - b.midi));
  return found.get(key);
}

export const judge = (ex, line, i, n) => judgeWith({ check, openAt }, ex, line, i, n);
