// The rules of first species: note against note.
//
// Each rule adds a "mark": { id, level, bar, ...details }.
//   level "mistake"  breaks a rule
//   level "weak"     is allowed, but worth another look
// The words that explain each id are in content/en/species1.json.

import { note, fromStep, interval } from './music.js';

export function makeExercise(data) {
  const cantus = data.cantus.map(note);
  const answer = data.answer.map(note);
  return { ...data, cantus, answer, above: data.position === 'above', range: data.range ?? rangeAround(answer) };
}

// The notes on offer: from the violin's low G (an octave lower for low lines)
// up to a few notes above Fux's own answer.
function rangeAround(answer) {
  const steps = answer.map((n) => n.step);
  const low = Math.min(...steps), high = Math.max(...steps);
  const spare = high - low >= 6 ? 2 : 3;
  const lowG = note(bestClef(answer) === 'bass' ? 'G2' : 'G3').step;
  return [fromStep(Math.min(lowG, low)).name, fromStep(high + spare).name];
}

// The clef that needs the fewest ledger lines.
export function bestClef(notes) {
  const outside = (bottom, top) => notes.reduce((sum, n) => sum + Math.max(0, bottom - n.step, n.step - top), 0);
  return outside(18, 26) < outside(30, 38) ? 'bass' : 'treble'; // G2 to A3, E4 to F5
}

const last = (ex) => ex.cantus.length - 1;

// Dorian, Mixolydian and Aeolian raise the note below the home note at the close (C#, F#, G#).
// Phrygian and Lydian don't: there the close already works with the notes of the mode.
export const raises = (ex) => ['D', 'G', 'A'].includes(ex.final);

// The note just below the home note, raised so that it pulls upwards (C# in Dorian).
export function isRaisedLeadingNote(ex, n) {
  const home = ex.cantus[last(ex)];
  return raises(ex) && n.alter === 1 && n.step % 7 === (home.step + 6) % 7 && (home.midi - n.midi + 120) % 12 === 1;
}

// ---------------------------------------------------------------- one bar

function barMarks(ex, i, n) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, ...more });
  const iv = interval(ex.cantus[i], n);
  const isLast = i === last(ex);

  if (n.alter !== 0 && !isRaisedLeadingNote(ex, n) && !(n.alter === -1 && n.step % 7 === 6)) add(raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake');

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
  if (ex.above ? n.midi < ex.cantus[i].midi : n.midi > ex.cantus[i].midi) add('crossing', 'weak');
  if (isRaisedLeadingNote(ex, n) && i !== last(ex) - 1) add('earlyLeadingNote', 'weak');
  return marks;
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

// The marks belong to bar i, the bar you arrive in.
function moveMarks(ex, i, from, to) {
  const marks = [];
  const add = (id, level, more = {}) => marks.push({ id, level, bar: i, from: i - 1, ...more });
  const before = interval(ex.cantus[i - 1], from);
  const after = interval(ex.cantus[i], to);
  const how = motion(ex.cantus[i - 1], ex.cantus[i], from, to);

  if (after.kind === 'perfect' && (how === 'similar' || how === 'parallel')) {
    const same = before.kind === 'perfect' && before.simple === after.simple;
    add(same ? 'parallelPerfect' : 'hiddenPerfect', 'mistake', { interval: after });
  } else if (after.kind === 'perfect' && how === 'contrary' && before.kind === 'perfect' && before.simple === after.simple) {
    add('perfectTwice', 'weak', { interval: after });
  }

  const leap = interval(from, to);
  const down = to.midi < from.midi;
  if (from.midi !== to.midi || from.step !== to.step) {
    if (leap.quality === 'A' || leap.quality === 'd') {
      const isTritone = leap.semitones === 6;
      add(isTritone ? 'tritoneLeap' : leap.number === 1 ? 'chromaticStep' : 'awkwardLeap', 'mistake', { interval: leap });
    } else if (leap.number > 8) add('tooWideLeap', 'mistake', { interval: leap });
    else if (leap.number === 7) add('seventhLeap', 'mistake', { interval: leap });
    else if (leap.label === 'M6') add('majorSixthLeap', 'mistake', { interval: leap });
    else if (leap.label === 'm6' && down) add('sixthDown', 'mistake', { interval: leap });
    else if (leap.number === 8 && down) add('octaveDown', 'weak', { interval: leap });
  }

  if (isRaisedLeadingNote(ex, from) && !(to.step === from.step + 1 && to.midi === from.midi + 1)) add('leadingNoteUp', 'mistake');
  if (from.alter === -1 && to.midi >= from.midi) add('flatDown', 'weak');
  return marks;
}

// --------------------------------------------------- the line as a whole

function lineMarks(ex, line) {
  const marks = [];
  const add = (id, bar, more = {}) => marks.push({ id, level: 'weak', bar, ...more });
  const leapSize = (i) => line[i + 1].step - line[i].step; // steps from bar i to i+1
  const isLeap = (d) => Math.abs(d) > 1;

  for (let i = 0; i + 2 < line.length; i++) {
    const a = leapSize(i), b = leapSize(i + 1);
    if (a === 0 && b === 0) add('sameNote', i + 2);
    if (isLeap(a) && isLeap(b) && a * b > 0) {
      const total = interval(line[i], line[i + 2]);
      if (total.kind === 'dissonant' || total.number > 8) add('twoLeaps', i + 2, { interval: total });
    }
    if (Math.abs(a) >= 4 && a * b > 0) add('leapNotTurned', i + 2);
  }

  // More than three thirds (or sixths) in a row that move together.
  let run = 1;
  for (let i = 1; i < line.length; i++) {
    const now = interval(ex.cantus[i], line[i]), was = interval(ex.cantus[i - 1], line[i - 1]);
    run = now.kind === 'imperfect' && now.number === was.number ? run + 1 : 1;
    if (run === 4) add('sameInterval', i, { interval: now });
  }

  // One highest point. Holding it for two bars counts as one, and so does
  // returning to it on the very last note, as Fux often does.
  const top = Math.max(...line.map((n) => n.midi));
  const peaks = line.map((n, i) => i).filter((i) => line[i].midi === top && (i === 0 || line[i - 1].midi !== top));
  if (peaks.length > 1 && peaks[1] !== line.length - 1) add('twoPeaks', peaks[1], { note: line[peaks[1]] });

  // A run in one direction whose ends form a tritone.
  let start = 0;
  for (let i = 1; i < line.length; i++) {
    const here = Math.sign(line[i].midi - line[i - 1].midi);
    const next = i + 1 < line.length ? Math.sign(line[i + 1].midi - line[i].midi) : 0;
    if (here !== next) {
      const span = interval(line[start], line[i]);
      if (i - start > 1 && span.label === 'A4') add('tritoneOutline', i, { interval: span });
      start = i;
    }
  }

  const leaps = line.slice(1).filter((n, i) => isLeap(leapSize(i))).length;
  if (leaps > line.length / 2) add('manyLeaps', null);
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
  const full = line.every(Boolean);
  if (full) marks.push(...lineMarks(ex, line));
  marks.sort((a, b) => (a.bar ?? 99) - (b.bar ?? 99)); // in the order of the bars, remarks on the whole line last
  return {
    full,
    mistakes: marks.filter((m) => m.level === 'mistake'),
    weak: marks.filter((m) => m.level === 'weak'),
  };
}

const ok = (marks) => !marks.some((m) => m.level === 'mistake');

// Every note that may be offered: the white keys, B flat and the raised leading note.
export function candidates(ex) {
  const [low, high] = ex.range.map((name) => note(name).step);
  const list = [];
  for (let step = low; step <= high; step++) {
    list.push(fromStep(step));
    if (step % 7 === 6) list.push(fromStep(step, -1));
    const raised = fromStep(step, 1);
    if (step % 7 !== 6 && step % 7 !== 2 && isRaisedLeadingNote(ex, raised)) list.push(raised);
  }
  return list;
}

// For each bar: the notes that break no rule AND still leave a way to finish.
// It walks through the bars left to right and then right to left, like solving a maze.
export function openNotes(ex, line) {
  const all = candidates(ex);
  const options = ex.cantus.map((_, i) => (line[i] ? [line[i]] : all).filter((n) => ok(barMarks(ex, i, n))));
  const joins = (i, a, b) => ok(moveMarks(ex, i, a, b));
  for (let i = 1; i < options.length; i++) options[i] = options[i].filter((b) => options[i - 1].some((a) => joins(i, a, b)));
  for (let i = options.length - 2; i >= 0; i--) options[i] = options[i].filter((a) => options[i + 1].some((b) => joins(i + 1, a, b)));
  return options;
}

// Guided mode: may this note stand in bar i, and if not, why?
export function judge(ex, line, i, n) {
  const withNote = line.map((old, k) => (k === i ? n : old));
  const { mistakes, weak } = check(ex, withNote);
  const near = (m) => m.bar === i || m.from === i;
  const reasons = mistakes.filter(near);
  if (!reasons.length) {
    const rest = line.map((old, k) => (k === i ? null : old));
    const open = openNotes(ex, rest)[i];
    if (!open.some((o) => o.name === n.name)) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i });
  }
  return { allowed: reasons.length === 0, reasons, weak: weak.filter(near) };
}
