// The rules of second, third and fourth species: two or four notes against one, and notes held over the bar line.
//
// The line is a list of notes, and ex.slots says where each one stands: { bar, at, length },
// with at and length as parts of a bar. In a mark, "bar" and "from" are places in that list.
// Marks look the same as in species1.js. The words are in content/en/species2.json, species3.json and species4.json.
//
// In fourth species a note is held over by writing the same note again after the bar line. The two halves
// are then one long note: see isTie.

import { slotsFrom } from './rhythm.js';
import { note, inKey, fromStep, interval, accidental, keyAlter } from './music.js';
import { leapMark, shapeMarks, sortMarks, ok, judgeWith, rangeFor } from './melody.js';
import { motion, sameWay, perfectAgain, isRaisedLeadingNote, raises, crossMarks, candidates as firstCandidates } from './species1.js';

// Two notes in every bar (or four) and one in the last. With "rest" the line leaves out the first one.
export function slotsOf(bars, rest, count = 2) {
  const slots = [];
  for (let bar = 0; bar < bars; bar++) {
    if (bar === bars - 1) slots.push({ bar, at: 0, length: 1 });
    else for (let k = bar === 0 && rest ? 1 : 0; k < count; k++) slots.push({ bar, at: k / count, length: 1 / count });
  }
  return slots;
}

export function makeExercise(data) {
  const cantus = data.cantus.map(note);
  const answer = data.answer?.map(note) ?? null;
  return { signature: 0, ...data, cantus, answer, slots: data.rhythm ? slotsFrom(data.rhythm, data.start) : slotsOf(cantus.length, data.rest, data.species === 3 ? 4 : 2), above: data.position === 'above', range: rangeFor(data, cantus, answer) };
}

const under = (ex, i) => ex.cantus[ex.slots[i].bar];
const isStrong = (ex, i) => ex.slots[i].at === 0;
const four = (ex) => ex.species === 3;
const held = (ex) => ex.species === 4;
// The last note of the last bar but one: from here both voices step into the end.
const inClosingBar = (ex, i) => !ex.part && ex.slots[i].bar === ex.cantus.length - 2;
const isClose = (ex, i) => !ex.part && i === ex.slots.length - 2;
const intervalAt = (ex, i, n) => interval(under(ex, i), n);

// Is note i the second half of a note that is held over the bar line?
export const isTie = (slots, line, i) => i > 0 && slots[i].at === 0 && Boolean(line[i - 1]) && line[i - 1].midi === line[i]?.midi;
const ties = (ex, i, from, to) => held(ex) && ex.slots[i].at === 0 && from.midi === to.midi;

// Fux's close has the home note held over: a seventh above or a second below, which steps down to the
// leading note. That needs a melody whose third note from the end agrees with the home note on the side of your line:
// against a D, the G above it is a fourth, but the G below it a fifth.
export function heldClose(ex, cantus, n) {
  const home = ex.cantus.at(-1), iv = interval(cantus, n);
  if (n.step % 7 !== home.step % 7) return false;
  return n.midi >= cantus.midi ? iv.simple === 7 : iv.simple === 2;
}
export function closeCanBeHeld(ex) {
  const [before, second, home] = ex.cantus.slice(-3);
  if (ex.cantus.length < 3 || second.step !== home.step + 1) return false;
  const [low, high] = ex.above ? [before, home] : [home, before];
  const octaves = Math.max(0, Math.ceil((low.midi - high.midi) / 12));
  return interval(low, fromStep(high.step + 7 * octaves, high.alter)).kind !== 'dissonant';
}

// In Aeolian the step up to the raised note is raised as well: F sharp, G sharp, A (Fux, p. 62).
const sixthDegree = (ex) => (ex.cantus.at(-1).step + 5) % 7;
export const isSixthRaised = (ex, n) => ex.final === 'A' && accidental(ex.signature, n) === 1 && n.step % 7 === sixthDegree(ex);
const isRaisedSixth = (ex, i, n) => isSixthRaised(ex, n) && inClosingBar(ex, i) && !isClose(ex, i);

// Is this a note of the mode? The raised sixth only belongs in the last bar but one.
export function foreignMarks(ex, n, sixthToo) {
  const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
  if (!accidental(ex.signature, n) || isRaisedLeadingNote(ex, n) || flatB || (sixthToo && isSixthRaised(ex, n))) return [];
  return [{ id: ex.final === 'A' && !ex.signature ? 'foreignNoteA' : raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', level: 'mistake' }];
}

// --------------------------------------------------------- one note by itself

// With ex.part the bars are only a part of a piece, so the rules for its beginning and end don't count.
function noteMarks(ex, i, n) {
  const marks = [];
  const iv = intervalAt(ex, i, n);
  const add = (id, level) => marks.push({ id, level, bar: i, interval: iv });
  const last = !ex.part && i === ex.slots.length - 1;
  const strong = isStrong(ex, i);

  for (const { id, level } of foreignMarks(ex, n, inClosingBar(ex, i) && !isClose(ex, i))) add(id, level);

  if (i === 0 && !ex.part) {
    if (iv.kind !== 'perfect' || (iv.simple === 5 && n.midi < ex.cantus[0].midi)) add(ex.above ? 'startAbove' : 'startBelow', 'mistake');
  } else if (last) {
    if (iv.simple !== 1) add('ending', 'mistake');
  } else if (isClose(ex, i)) {
    const onTop = n.midi >= under(ex, i).midi;
    if (!(onTop ? iv.simple === 6 && iv.quality === 'M' : iv.simple === 3 && iv.quality === 'm')) add(ex.above ? 'closeAbove2' : 'closeBelow2', 'mistake');
  } else if (strong && held(ex)) {
    // Whether a dissonance is right here depends on the note before it: see stepMarks.
  } else if (strong && iv.kind === 'dissonant') {
    add(four(ex) ? 'firstDissonance' : 'strongDissonance', 'mistake');
  } else if (strong && iv.number === 1 && (i || !ex.part)) {
    add(four(ex) ? 'firstUnison' : 'strongUnison', 'mistake');
  }
  // Fux wants a fifth on the first beat of that bar. Below a Phrygian melody there is none.
  if (!four(ex) && !held(ex) && !ex.part && i === ex.slots.length - 3 && iv.kind !== 'dissonant' && iv.simple !== 5 && (ex.above || ex.final !== 'E')) add('closeFifth', 'weak');

  if (iv.number > 10) add('farApart', 'weak');
  if (ex.above ? n.midi < under(ex, i).midi : n.midi > under(ex, i).midi) add(!ex.part && ex.slots[i].bar >= ex.cantus.length - 2 ? 'crossingClose' : 'crossing', 'weak');
  if (isRaisedLeadingNote(ex, n) && !(four(ex) ? inClosingBar(ex, i) : isClose(ex, i))) add('earlyLeadingNote', 'weak');
  return [...marks, ...crossMarks(ex, ex.slots[i].bar, i, n, strong, ex.slots[i].at + ex.slots[i].length === 1)];
}

// ------------------------------------------------- from one note to the next

function stepMarks(ex, i, from, to) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, from: i - 1, ...more });
  if (held(ex) && isStrong(ex, i)) {
    const iv = intervalAt(ex, i, to);
    const closing = inClosingBar(ex, i);
    if (closing && closeCanBeHeld(ex) && !(ties(ex, i, from, to) && heldClose(ex, under(ex, i), to))) add(ex.above ? 'closeHeldAbove' : 'closeHeldBelow', 'mistake', { interval: iv });
    if (ties(ex, i, from, to)) {
      if (intervalAt(ex, i - 1, from).kind === 'dissonant') add('unprepared', 'mistake', { interval: intervalAt(ex, i - 1, from) });
      return marks; // one long note: nothing moves here but the cantus
    }
    if (iv.kind === 'dissonant') add('notHeld', 'mistake', { interval: iv });
    else if (!closing && canHold(ex, i, from)) add('couldHold', 'weak');
  }
  if (from.midi === to.midi) add('repeated2', 'mistake');

  // Into the next bar both voices move, and the rules of first species hold.
  if (isStrong(ex, i)) {
    const before = intervalAt(ex, i - 1, from), after = intervalAt(ex, i, to);
    const how = motion(under(ex, i - 1), under(ex, i), from, to);
    if (after.kind === 'perfect' && sameWay(how)) {
      add(perfectAgain(before, after) ? 'parallelPerfect' : 'hiddenPerfect', 'mistake', { interval: after });
    }
    if (how === 'contrary' && after.simple === 1 && after.number < before.number && Math.abs(to.step - from.step) > 1) add('leapIntoOctave', 'mistake', { interval: after });
  }

  const leap = leapMark(from, to);
  // With shorter notes Fux twice leaps a minor sixth down (in his G below and A above).
  if (leap) marks.push({ ...leap, ...(leap.id === 'sixthDown' && { id: 'sixthDown2', level: 'weak' }), bar: i, from: i - 1 });
  if (isRaisedLeadingNote(ex, from) && to.midi !== from.midi + 1 && !(four(ex) && inClosingBar(ex, i))) add('leadingNoteUp', isClose(ex, i - 1) ? 'mistake' : 'weak');
  if (isRaisedSixth(ex, i - 1, from) && !isRaisedLeadingNote(ex, to)) add('leadingNoteUp', 'mistake');
  if (accidental(ex.signature, from) === -1 && to.midi > from.midi) add('flatDown', 'weak');
  return marks;
}

// Would it have been right to hold this note over into place i?
function canHold(ex, i, n) {
  if (ex.slots[i].length !== 0.5 || intervalAt(ex, i - 1, n).kind === 'dissonant') return false;
  return intervalAt(ex, i, n).kind !== 'dissonant' || resolves(ex, i, n, inKey(ex.signature, n.step - 1));
}

// A held dissonance steps down to a consonance. Below the cantus a seventh would do that into an octave, and that Fux leaves out.
const resolves = (ex, i, n, next) => n.step - next.step === 1 && intervalAt(ex, i, next).kind !== 'dissonant' && !seventhBelow(ex, i, n);
const seventhBelow = (ex, i, n) => intervalAt(ex, i, n).simple === 7 && n.midi < under(ex, i).midi;

// ------------------------------------------------------- three notes in a row

// The cambiata: the second of four notes steps down to a dissonance, leaps a third down to a consonance,
// and then the line steps up again (Fux, p. 65).
const isCambiata = (ex, i, a, b, c) => isCambiataLeap(ex, i + 1, b, c) && b.step - a.step === -1;
const isCambiataLeap = (ex, i, b, c) => four(ex) && ex.slots[i].at === 0.5 && c.step - b.step === -2
  && intervalAt(ex, i - 1, b).kind === 'dissonant' && intervalAt(ex, i, c).kind !== 'dissonant';

// a may be missing at the very beginning: then only b and c count.
function turnMarks(ex, i, a, b, c) {
  const marks = [];
  if (held(ex) && isStrong(ex, i - 1) && ties(ex, i - 1, a, b)) {
    const before = intervalAt(ex, i - 2, a), now = intervalAt(ex, i - 1, b), after = intervalAt(ex, i - 1, c);
    const add = (id, level, interval) => marks.push({ id, level, bar: i, from: i - 1, bars: [i - 2, i - 1, i], interval });
    if (now.kind === 'dissonant') {
      if (seventhBelow(ex, i - 1, b)) add('seventhBelow', 'mistake', now);
      else if (!resolves(ex, i - 1, b, c)) add('resolution', 'mistake', now);
    }
    // Without the holding over, both voices would go in parallel from one perfect interval to the next.
    // Fux forbids it with octaves and unisons (p. 71), but he writes such fifths himself, below the melody in E.
    if (now.kind === 'dissonant' && before.simple === 1 && after.simple === 1) add('heldParallel', 'mistake', after);
    return marks;
  }
  // A dissonance away from the first beat only fills the space of a third.
  if (!isStrong(ex, i - 1) && intervalAt(ex, i - 1, b).kind === 'dissonant' && !isClose(ex, i - 1) && i > 1 && !ties(ex, i, b, c)) {
    const inStep = Math.abs(b.step - a.step) === 1, outStep = Math.abs(c.step - b.step) === 1;
    const add = (id) => marks.push({ id, level: 'mistake', bar: i - 1, from: i - 2, bars: [i - 2, i - 1, i], interval: intervalAt(ex, i - 1, b) });
    if (isCambiata(ex, i - 1, a, b, c)) return marks; // the one exception
    if (!inStep || !outStep) add('dissonanceLeap');
    else if (b.step - a.step !== c.step - b.step) add('dissonanceBack');
    else if (four(ex) && !isStrong(ex, i) && intervalAt(ex, i, c).kind === 'dissonant') add('dissonanceRow');
  }
  if (four(ex)) {
    if (i > 2 && isCambiataLeap(ex, i - 1, a, b) && c.step - b.step !== 1) marks.push({ id: 'cambiataTurn', level: 'mistake', bar: i, from: i - 1, bars: [i - 2, i - 1, i] });
    return marks;
  }
  // From one first beat to the next, unless a fourth or more lies between.
  if (isStrong(ex, i) && isStrong(ex, i - 2) && !ties(ex, i, b, c) && Math.abs(b.step - a.step) < 3) {
    const before = intervalAt(ex, i - 2, a), after = intervalAt(ex, i, c);
    const how = motion(under(ex, i - 2), under(ex, i), a, c);
    if (after.kind === 'perfect' && sameWay(how)) {
      const same = perfectAgain(before, after);
      marks.push({ id: same ? 'parallelBeats' : 'hiddenBeats', level: 'mistake', bar: i, from: i - 2, bars: [i - 2, i - 1, i], interval: after });
    }
  }
  return marks;
}

// With four notes in a bar the ear may still connect the third one with the next first one,
// unless a leap of a fourth or more lies between. Fux doesn't mention it, Schenker does (p. 303).
function nearMarks(ex, line) {
  const marks = [];
  for (let i = 4; i < line.length; i += 4) {
    const [a, b, c] = [line[i - 2], line[i - 1], line[i]];
    if (!a || !b || !c || Math.abs(c.step - b.step) > 2 || Math.abs(b.step - a.step) > 2) continue;
    const before = intervalAt(ex, i - 2, a), after = intervalAt(ex, i, c);
    const how = motion(under(ex, i - 2), under(ex, i), a, c);
    if (after.kind === 'perfect' && before.simple === after.simple && sameWay(how)) {
      marks.push({ id: 'parallelNear', level: 'weak', bar: i, from: i - 2, bars: [i - 2, i - 1, i], interval: after });
    }
  }
  return marks;
}

// The same perfect interval in the weak halves of three bars or more, with notes held over (Bellermann, p. 178).
function rowMarks(ex, line) {
  const marks = [];
  let row = [];
  for (let i = 0; i < line.length - 1; i++) {
    if (isStrong(ex, i)) { if (!isTie(ex.slots, line, i)) row = []; continue; }
    const iv = line[i] && intervalAt(ex, i, line[i]);
    if (iv?.kind !== 'perfect') { row = []; continue; }
    if (row.length && row[0].iv.simple !== iv.simple) row = [];
    row.push({ i, iv });
    if (row.length === 3) marks.push({ id: 'heldRow', level: 'weak', bar: i, from: row[0].i, bars: row.map((r) => r.i), interval: iv });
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
  // When the voices stay crossed or far apart for a while, once is enough.
  for (const id of ['crossing', 'crossingClose', 'farApart']) {
    const places = new Set(marks.filter((m) => m.id === id).map((m) => m.bar));
    for (let k = marks.length - 1; k >= 0; k--) if (marks[k].id === id && places.has(marks[k].bar - 1)) marks.splice(k, 1);
  }
  if (four(ex)) marks.push(...nearMarks(ex, line));
  if (held(ex)) marks.push(...rowMarks(ex, line));
  // For the shape of the line a note that is held over counts once.
  const places = line.map((_, i) => i).filter((i) => !(held(ex) && isTie(ex.slots, line, i)));
  marks.push(...shapeMarks(places.map((i) => line[i])).map((m) => ({ ...m, bar: m.bar === null ? null : places[m.bar], ...(m.bars && { bars: m.bars.map((i) => places[i]) }) })));
  return sortMarks(marks, line.every(Boolean));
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
