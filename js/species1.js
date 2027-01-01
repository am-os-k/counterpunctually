// The rules of first species: note against note.
//
// Each rule adds a "mark": { id, level, bar, ...details }.
//   level "mistake"  breaks a rule
//   level "weak"     is allowed, but worth another look
// The words that explain each id are in content/en/species1.json.

import { note, fromStep, interval, inKey, accidental, contradicts } from './music.js';
import { leapMark, shapeMarks, sortMarks, ok, openPaths, judgeWith, rangeFor } from './melody.js';

export function makeExercise(data) {
  const cantus = data.cantus.map(note);
  const answer = data.answer?.map(note) ?? null; // without one there is nothing to compare with: see practice.js
  return { signature: 0, ...data, cantus, answer, above: data.position === 'above', range: rangeFor(data, cantus, answer) };
}

const last = (ex) => ex.cantus.length - 1;

// Dorian, Mixolydian and Aeolian raise the note below the home note at the close (C#, F#, G#).
// Phrygian, Lydian and Ionian don't: there the close already works with the notes of the mode.
// "final" names the mode by its white keys. A melody in D major counts as C, one in B minor as A.
export const raises = (ex) => ['D', 'G', 'A'].includes(ex.final);

// The note just below the home note, raised so that it pulls upwards (C# in Dorian).
export function isRaisedLeadingNote(ex, n) {
  const home = ex.home ?? ex.cantus[last(ex)];
  return raises(ex) && accidental(ex.signature, n) === 1 && n.step % 7 === (home.step + 6) % 7 && (home.midi - n.midi + 120) % 12 === 1;
}

// A cross relation: B in one voice and B flat in the other, right after it. Schenker forbids it (1910, p. 226), and none of the old
// answers in two or three voices has one. The cantus is known, so this can be said about one note of yours: it is in place i and
// lasts from the beginning of its bar ("starts") or up to the end ("ends"). "own" is where it stands, for the score.
export function crossMarks(ex, bar, i, n, starts = true, ends = true) {
  const marks = [], before = ex.cantus[bar - 1], after = ex.cantus[bar + 1];
  const add = (from, to, first, then) => marks.push({ id: 'crossRelation', level: 'mistake', bar: to, from, own: [i], first, then });
  if (starts && contradicts(before, n)) add(i - 1, i, before, n);
  if (ends && contradicts(n, after)) add(i, i + 1, n, after);
  return marks;
}

// ---------------------------------------------------------------- one bar

function barMarks(ex, i, n) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, ...more });
  const iv = interval(ex.cantus[i], n);
  const isLast = i === last(ex);

  const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
  if (accidental(ex.signature, n) && !isRaisedLeadingNote(ex, n) && !flatB) add(raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake');

  if (iv.kind === 'dissonant') {
    add(iv.simple === 4 && iv.quality === 'P' ? 'fourth' : 'dissonance', 'mistake', { interval: iv });
  } else if (i === 0) {
    const fifthBelow = iv.simple === 5 && n.midi < ex.cantus[0].midi;
    if (iv.kind !== 'perfect' || fifthBelow) add(ex.above ? 'startAbove' : 'startBelow', 'mistake', { interval: iv });
  } else if (isLast) {
    if (iv.simple !== 1) add('ending', 'mistake', { interval: iv });
  } else if (iv.number === 1) {
    add('unisonInside', 'mistake', { interval: iv });
  }

  if (i === last(ex) - 1 && iv.kind !== 'dissonant') {
    const onTop = n.midi >= ex.cantus[i].midi;
    const right = onTop ? iv.simple === 6 && iv.quality === 'M' : iv.simple === 3 && iv.quality === 'm';
    if (!right) add(ex.above ? 'closeAbove' : 'closeBelow', 'mistake', { interval: iv });
  }

  if (iv.number > 10) add('farApart', 'weak', { interval: iv });
  if (ex.above ? n.midi < ex.cantus[i].midi : n.midi > ex.cantus[i].midi) add(!ex.part && i >= ex.cantus.length - 2 ? 'crossingClose' : 'crossing', 'weak');
  if (isRaisedLeadingNote(ex, n) && i !== last(ex) - 1) add('earlyLeadingNote', 'weak');
  return [...marks, ...crossMarks(ex, i, i, n)];
}

// ------------------------------------------- from one bar to the next

export function motion(c1, c2, n1, n2) {
  const cantus = Math.sign(c2.midi - c1.midi);
  const line = Math.sign(n2.midi - n1.midi);
  if (!cantus && !line) return 'none';
  if (!cantus || !line) return 'oblique';
  if (cantus !== line) return 'contrary';
  return interval(c1, n1).number === interval(c2, n2).number ? 'parallel' : 'similar';
}

// Two tests that every species needs. What it then allows or forbids is its own affair.
// Do both voices go up, or both down? how: what motion() says.
export const sameWay = (how) => how === 'similar' || how === 'parallel';
// The same perfect interval two times: two fifths, or two octaves or unisons.
export const perfectAgain = (before, after) => after.kind === 'perfect' && before.kind === 'perfect' && before.simple === after.simple;

// The marks belong to bar i, the bar you arrive in.
function moveMarks(ex, i, from, to) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, from: i - 1, ...more });
  const before = interval(ex.cantus[i - 1], from);
  const after = interval(ex.cantus[i], to);
  const how = motion(ex.cantus[i - 1], ex.cantus[i], from, to);

  if (after.kind === 'perfect' && sameWay(how)) {
    add(perfectAgain(before, after) ? 'parallelPerfect' : 'hiddenPerfect', 'mistake', { interval: after });
  } else if (how === 'contrary' && perfectAgain(before, after)) {
    add('perfectTwice', 'weak', { interval: after });
  }

  // Fux: the voices may not close in on an octave or unison while yours leaps.
  if (how === 'contrary' && after.simple === 1 && after.number < before.number && Math.abs(to.step - from.step) > 1) add('leapIntoOctave', 'mistake', { interval: after });

  const leap = leapMark(from, to);
  if (leap) marks.push({ ...leap, bar: i, from: i - 1 });

  if (isRaisedLeadingNote(ex, from) && !(to.step === from.step + 1 && to.midi === from.midi + 1)) add('leadingNoteUp', 'mistake');
  if (accidental(ex.signature, from) === -1 && to.midi >= from.midi) add('flatDown', 'weak');
  return marks;
}

// --------------------------------------------------- the line as a whole

function lineMarks(ex, line) {
  const marks = shapeMarks(line);
  // More than three thirds (or sixths) in a row that move together.
  let run = 1;
  for (let i = 1; i < line.length; i++) {
    if (!line[i] || !line[i - 1]) { run = 1; continue; }
    const now = interval(ex.cantus[i], line[i]), was = interval(ex.cantus[i - 1], line[i - 1]);
    run = now.kind === 'imperfect' && now.number === was.number ? run + 1 : 1;
    if (run === 4) marks.push({ id: 'sameInterval', level: 'weak', bar: i, bars: [i - 3, i - 2, i - 1, i], interval: now });
  }
  // Three or more fifths, octaves or unisons in a row, in any order. The old answers never have more than two. One remark for the
  // whole row: it stands in the third bar and lists them all.
  let row = [];
  line.forEach((n, i) => {
    if (!n || interval(ex.cantus[i], n).kind !== 'perfect') { row = []; return; }
    row.push(i);
    if (row.length === 3) marks.push({ id: 'perfectRow', level: 'weak', bar: i, bars: row });
  });
  return marks;
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty bars are null.
export function check(ex, line) {
  const marks = [];
  line.forEach((n, i) => {
    if (!n) return;
    marks.push(...barMarks(ex, i, n));
    if (i > 0 && line[i - 1]) marks.push(...moveMarks(ex, i, line[i - 1], n));
  });
  marks.push(...lineMarks(ex, line));
  return sortMarks(marks, line.every(Boolean));
}

// Every note that may be offered: the notes of the key (the white keys and B flat, when it has no signature) and the raised leading note.
export function candidates(ex) {
  const [low, high] = ex.range.map((name) => note(name).step);
  const list = [];
  for (let step = low; step <= high; step++) {
    const plain = inKey(ex.signature, step);
    list.push(plain);
    if (!ex.signature && step % 7 === 6) list.push(fromStep(step, -1));
    const raised = plain.alter < 1 && fromStep(step, plain.alter + 1);
    if (raised && isRaisedLeadingNote(ex, raised)) list.push(raised);
  }
  return list;
}

// For each bar: the notes that break no rule AND still leave a way to finish.
export function openNotes(ex, line) {
  const all = candidates(ex);
  return openPaths(
    ex.cantus.map((_, i) => (line[i] ? [line[i]] : all).filter((n) => ok(barMarks(ex, i, n)))),
    (i, a, b) => ok(moveMarks(ex, i, a, b)),
  );
}

export const judge = (ex, line, i, n) => judgeWith({ check, openNotes }, ex, line, i, n);
