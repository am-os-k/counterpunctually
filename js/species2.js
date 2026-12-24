// The rules of second species: two notes against one.
//
// The line is a list of notes, and ex.slots says where each one stands: { bar, at, length },
// with at and length as parts of a bar. In a mark, "bar" and "from" are places in that list.
// Marks look the same as in species1.js. The words are in content/en/species2.json.

import { note, fromStep, interval, accidental, keyAlter } from './music.js';
import { leapMark, shapeMarks, sortMarks, ok, judgeWith, rangeAround } from './melody.js';
import { motion, isRaisedLeadingNote, raises, candidates as firstCandidates } from './species1.js';

// Two notes in every bar and one in the last. With "rest" the line enters halfway through the first bar.
export function slotsOf(bars, rest) {
  const slots = [];
  for (let bar = 0; bar < bars; bar++) {
    if (bar === bars - 1) slots.push({ bar, at: 0, length: 1 });
    else slots.push(...(bar === 0 && rest ? [] : [{ bar, at: 0, length: 0.5 }]), { bar, at: 0.5, length: 0.5 });
  }
  return slots;
}

export function makeExercise(data) {
  const cantus = data.cantus.map(note);
  const answer = data.answer.map(note);
  return { signature: 0, ...data, cantus, answer, slots: slotsOf(cantus.length, data.rest), above: data.position === 'above', range: data.range ?? rangeAround(answer) };
}

const under = (ex, i) => ex.cantus[ex.slots[i].bar];
const isStrong = (ex, i) => ex.slots[i].at === 0;
// The last note of the last bar but one: from here both voices step into the end.
const isClose = (ex, i) => !ex.part && i === ex.slots.length - 2;
const intervalAt = (ex, i, n) => interval(under(ex, i), n);

// In Aeolian the fifth in the last bar but one is raised as well as the sixth after it: F sharp, G sharp, A (Fux, p. 62).
const sixthDegree = (ex) => (ex.cantus.at(-1).step + 5) % 7;
const isRaisedSixth = (ex, i, n) => ex.final === 'A' && i === ex.slots.length - 3 && accidental(ex.signature, n) === 1 && n.step % 7 === sixthDegree(ex);

// --------------------------------------------------------- one note by itself

// With ex.part the bars are only a part of a piece, so the rules for its beginning and end don't count.
function noteMarks(ex, i, n) {
  const marks = [];
  const iv = intervalAt(ex, i, n);
  const add = (id, level) => marks.push({ id, level, bar: i, interval: iv });
  const last = !ex.part && i === ex.slots.length - 1;
  const strong = isStrong(ex, i);

  const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
  if (accidental(ex.signature, n) && !isRaisedLeadingNote(ex, n) && !isRaisedSixth(ex, i, n) && !flatB) add(ex.final === 'A' && !ex.signature ? 'foreignNoteA' : raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake');

  if (i === 0 && !ex.part) {
    if (iv.kind !== 'perfect' || (iv.simple === 5 && n.midi < ex.cantus[0].midi)) add(ex.above ? 'startAbove' : 'startBelow', 'mistake');
  } else if (last) {
    if (iv.simple !== 1) add('ending', 'mistake');
  } else if (isClose(ex, i)) {
    const onTop = n.midi >= under(ex, i).midi;
    if (!(onTop ? iv.simple === 6 && iv.quality === 'M' : iv.simple === 3 && iv.quality === 'm')) add(ex.above ? 'closeAbove2' : 'closeBelow2', 'mistake');
  } else if (strong && iv.kind === 'dissonant') {
    add('strongDissonance', 'mistake');
  } else if (strong && iv.number === 1) {
    add('strongUnison', 'mistake');
  }
  // Fux wants a fifth on the first beat of that bar. Below a Phrygian melody there is none.
  if (!ex.part && i === ex.slots.length - 3 && iv.kind !== 'dissonant' && iv.simple !== 5 && (ex.above || ex.final !== 'E')) add('closeFifth', 'weak');

  if (iv.number > 10) add('farApart', 'weak');
  if (ex.above ? n.midi < under(ex, i).midi : n.midi > under(ex, i).midi) add('crossing', 'weak');
  if (isRaisedLeadingNote(ex, n) && !isClose(ex, i)) add('earlyLeadingNote', 'weak');
  return marks;
}

// ------------------------------------------------- from one note to the next

function stepMarks(ex, i, from, to) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, from: i - 1, ...more });
  if (from.midi === to.midi) add('repeated2', 'mistake');

  // Into the next bar both voices move, and the rules of first species hold.
  if (isStrong(ex, i)) {
    const before = intervalAt(ex, i - 1, from), after = intervalAt(ex, i, to);
    const how = motion(under(ex, i - 1), under(ex, i), from, to);
    if (after.kind === 'perfect' && (how === 'similar' || how === 'parallel')) {
      add(before.kind === 'perfect' && before.simple === after.simple ? 'parallelPerfect' : 'hiddenPerfect', 'mistake', { interval: after });
    }
    if (how === 'contrary' && after.simple === 1 && after.number < before.number && Math.abs(to.step - from.step) > 1) add('leapIntoOctave', 'mistake', { interval: after });
  }

  const leap = leapMark(from, to);
  // With shorter notes Fux twice leaps a minor sixth down (in his G below and A above).
  if (leap) marks.push({ ...leap, ...(leap.id === 'sixthDown' && { id: 'sixthDown2', level: 'weak' }), bar: i, from: i - 1 });
  if (isRaisedLeadingNote(ex, from) && to.midi !== from.midi + 1) add('leadingNoteUp', isClose(ex, i - 1) ? 'mistake' : 'weak');
  if (isRaisedSixth(ex, i - 1, from) && !isRaisedLeadingNote(ex, to)) add('leadingNoteUp', 'mistake');
  if (accidental(ex.signature, from) === -1 && to.midi > from.midi) add('flatDown', 'weak');
  return marks;
}

// ------------------------------------------------------- three notes in a row

// a may be missing at the very beginning: then only b and c count.
function turnMarks(ex, i, a, b, c) {
  const marks = [];
  // A dissonance on the second beat only fills the space of a third.
  if (!isStrong(ex, i - 1) && intervalAt(ex, i - 1, b).kind === 'dissonant' && !isClose(ex, i - 1) && i > 1) {
    const inStep = Math.abs(b.step - a.step) === 1, outStep = Math.abs(c.step - b.step) === 1;
    const add = (id) => marks.push({ id, level: 'mistake', bar: i - 1, from: i - 2, bars: [i - 2, i - 1, i], interval: intervalAt(ex, i - 1, b) });
    if (!inStep || !outStep) add('dissonanceLeap');
    else if (b.step - a.step !== c.step - b.step) add('dissonanceBack');
  }
  // From one first beat to the next, unless a fourth or more lies between.
  if (isStrong(ex, i) && isStrong(ex, i - 2) && Math.abs(b.step - a.step) < 3) {
    const before = intervalAt(ex, i - 2, a), after = intervalAt(ex, i, c);
    const how = motion(under(ex, i - 2), under(ex, i), a, c);
    if (after.kind === 'perfect' && (how === 'similar' || how === 'parallel')) {
      const same = before.kind === 'perfect' && before.simple === after.simple;
      marks.push({ id: same ? 'parallelBeats' : 'hiddenBeats', level: 'mistake', bar: i, from: i - 2, bars: [i - 2, i - 1, i], interval: after });
    }
  }
  return marks;
}

// ------------------------------------------------------------ public parts

export function check(ex, line) {
  const marks = [];
  line.forEach((n, i) => {
    if (!n) return;
    marks.push(...noteMarks(ex, i, n));
    const before = line[i - 1];
    if (i && before) marks.push(...stepMarks(ex, i, before, n));
    if (i > 1 && before && line[i - 2]) marks.push(...turnMarks(ex, i, line[i - 2], before, n));
  });
  // When the voices stay crossed for a while, once is enough.
  const crossed = new Set(marks.filter((m) => m.id === 'crossing').map((m) => m.bar));
  for (let k = marks.length - 1; k >= 0; k--) if (marks[k].id === 'crossing' && crossed.has(marks[k].bar - 1)) marks.splice(k, 1);
  const full = line.every(Boolean);
  if (full) marks.push(...shapeMarks(line));
  return sortMarks(marks, full);
}

export function candidates(ex) {
  const list = firstCandidates(ex);
  if (ex.final !== 'A') return list;
  const raised = list.filter((n) => n.step % 7 === sixthDegree(ex) && n.alter === keyAlter(ex.signature, n.step)).map((n) => fromStep(n.step, n.alter + 1));
  return [...list, ...raised].sort((a, b) => a.midi - b.midi);
}

// For each place: the notes that break no rule AND still leave a way to finish.
// Because some rules are about three notes, it walks from pair to pair.
const memory = new WeakMap(); // what was worked out before, for each exercise
export function openNotes(ex, line) {
  if (!memory.has(ex)) {
    const all = candidates(ex);
    memory.set(ex, { all, fits: ex.slots.map((_, i) => new Set(all.filter((n) => ok(noteMarks(ex, i, n))).map((n) => n.name))), steps: new Map(), turns: new Map(), lines: new Map() });
  }
  const { all, fits, steps, turns, lines } = memory.get(ex);
  const written = line.map((n) => n?.name ?? '').join();
  if (lines.has(written)) return lines.get(written);
  const remember = (map, key, work) => { if (!map.has(key)) map.set(key, work()); return map.get(key); };
  const joins = (i, a, b) => remember(steps, `${i} ${a.name} ${b.name}`, () => ok(stepMarks(ex, i, a, b)));
  const turnsWell = (i, a, b, c) => remember(turns, `${i} ${a.name} ${b.name} ${c.name}`, () => ok(turnMarks(ex, i, a, b, c)));

  const options = line.map((n, i) => (n ? [n] : all).filter((o) => fits[i].has(o.name) || (n && ok(noteMarks(ex, i, o)))));
  // pairs[i]: the pairs of notes for the places i and i + 1.
  const pairs = options.slice(1).map((next, i) => options[i].flatMap((a) => next.filter((b) => joins(i + 1, a, b)).map((b) => [a, b])));
  const meets = ([a, b], [b2, c], i) => b.name === b2.name && turnsWell(i, a, b, c);
  for (let i = 1; i < pairs.length; i++) pairs[i] = pairs[i].filter((p) => pairs[i - 1].some((q) => meets(q, p, i + 1)));
  for (let i = pairs.length - 2; i >= 0; i--) pairs[i] = pairs[i].filter((p) => pairs[i + 1].some((q) => meets(p, q, i + 2)));
  const open = options.map((list, i) => {
    const alive = new Set(i ? pairs[i - 1].map((p) => p[1].name) : pairs[0].map((p) => p[0].name));
    return list.filter((n) => alive.has(n.name));
  });
  if (lines.size > 200) lines.clear();
  lines.set(written, open);
  return open;
}

export const judge = (ex, line, i, n) => judgeWith({ check, openNotes }, ex, line, i, n);
export { motion, raises, isRaisedLeadingNote };
