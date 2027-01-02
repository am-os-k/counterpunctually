// The rules for one melody by itself: what a singer can leap, and what gives a line its shape.
// First species uses the first half as well. The second half checks a cantus firmus you write yourself.
//
// Marks look the same as in species1.js: { id, level, bar, ...details }.

import { note, fromStep, interval, accidental } from './music.js';

// The rule this move breaks, or null.
export function leapMark(from, to) {
  if (from.midi === to.midi && from.step === to.step) return null;
  const leap = interval(from, to);
  const down = to.midi < from.midi;
  const mark = (id, level = 'mistake') => ({ id, level, interval: leap });
  if (leap.quality === 'A' || leap.quality === 'd') {
    if (leap.semitones === 6) return mark('tritoneLeap');
    return mark(leap.number === 1 ? 'chromaticStep' : 'awkwardLeap');
  }
  if (leap.number > 8) return mark('tooWideLeap');
  if (leap.number === 7) return mark('seventhLeap');
  if (leap.label === 'M6') return mark('majorSixthLeap');
  if (leap.label === 'm6' && down) return mark('sixthDown');
  if (leap.number === 8 && down) return mark('octaveDown', 'weak');
  return null;
}

// Remarks on the line as a whole. A mark that is about several bars lists them in "bars".
// While notes are missing (null), it says only what is certain already, whatever comes in the gaps.
// alone: a cantus firmus by itself. In the old ones a line turns back after a fourth too, 97 times out of 105. In added lines it often goes on.
export function shapeMarks(line, alone = false) {
  const marks = [];
  const add = (id, bar, more = {}) => marks.push({ id, level: 'weak', bar, ...more });
  const leapSize = (i) => line[i + 1].step - line[i].step; // steps from bar i to i+1
  const isLeap = (d) => Math.abs(d) > 1;

  for (let i = 0; i + 2 < line.length; i++) {
    if (!line[i] || !line[i + 1] || !line[i + 2]) continue;
    const a = leapSize(i), b = leapSize(i + 1);
    const bars = [i, i + 1, i + 2];
    // Three bars on one note are allowed in an added line (Albrechtsberger 1790, p. 24).
    if (a === 0 && b === 0 && line[i + 3]?.step === line[i].step) add('sameNote', i + 3, { bars: [...bars, i + 3] });
    if (isLeap(a) && isLeap(b) && a * b > 0) {
      const total = interval(line[i], line[i + 2]);
      if (total.kind === 'dissonant' || total.number > 8) add('twoLeaps', i + 2, { bars, interval: total });
    }
    if (Math.abs(a) >= 4 && a * b > 0) add('leapNotTurned', i + 2, { bars });
    if (alone && Math.abs(a) === 3 && a * b > 0) add('fourthNotTurned', i + 2, { bars });
  }

  // A run in one direction whose ends form a tritone. Next to a gap nobody knows yet where the run begins or ends.
  let start = line[0] ? 0 : null;
  for (let i = 1; i < line.length; i++) {
    const way = (k) => (line[k - 1] && line[k] ? Math.sign(line[k].midi - line[k - 1].midi) : null);
    const here = way(i), next = i + 1 < line.length ? way(i + 1) : 0;
    if (here === null || next === null) start = null;
    else if (here !== next) {
      const span = start !== null && interval(line[start], line[i]);
      const bars = Array.from({ length: i - start + 1 }, (_, k) => start + k);
      if (span && i - start > 1 && span.label === 'A4') add('tritoneOutline', i, { bars, interval: span });
      start = i;
    }
  }
  if (!line.every(Boolean)) return marks;

  // One highest point. Holding it for two bars counts as one, and so does
  // returning to it on the very last note, as Fux often does.
  const top = Math.max(...line.map((n) => n.midi));
  const peaks = line.map((n, i) => i).filter((i) => line[i].midi === top && (i === 0 || line[i - 1].midi !== top));
  if (peaks.length > 1 && peaks[1] !== line.length - 1) add('twoPeaks', peaks[1], { bars: peaks });

  const leaps = line.slice(1).filter((n, i) => isLeap(leapSize(i))).length;
  if (leaps > line.length / 2) add('manyLeaps', null);
  return marks;
}

// Schenker: four or more notes in a row that spell out one chord. Returns the first such run, or null.
function chordRun(line) {
  const letters = (n) => n.step % 7;
  for (let i = 0; i < line.length; i++) {
    for (let root = 0; root < 7; root++) {
      let end = i;
      while (line[end] && [0, 2, 4].includes((letters(line[end]) - root + 7) % 7)) end++;
      const run = line.slice(i, end);
      if (run.length >= 4 && new Set(run.map(letters)).size === 3) return run.map((_, k) => i + k);
    }
  }
  return null;
}

// Turns a list of marks into a result, in the order of the bars, remarks on the whole line last.
export function sortMarks(marks, full) {
  marks.sort((a, b) => (a.bar ?? 99) - (b.bar ?? 99));
  return {
    full,
    mistakes: marks.filter((m) => m.level === 'mistake'),
    weak: marks.filter((m) => m.level === 'weak'),
  };
}

export const ok = (marks) => !marks.some((m) => m.level === 'mistake');

// options: for each bar, the notes that fit there by themselves. joins(i, a, b): may a in bar i-1 move to b?
// Keeps the notes that still leave a way from the first bar to the last.
// It walks through the bars left to right and then right to left, like solving a maze.
export function openPaths(options, joins) {
  for (let i = 1; i < options.length; i++) options[i] = options[i].filter((b) => options[i - 1].some((a) => joins(i, a, b)));
  for (let i = options.length - 2; i >= 0; i--) options[i] = options[i].filter((a) => options[i + 1].some((b) => joins(i + 1, a, b)));
  return options;
}

// Has the note in this place a part in what the mark says? It can also be about notes that come later.
export const isAbout = (m, i) => m.bar === i || m.from === i || Boolean(m.places?.includes(i) || m.bars?.includes(i));

// Guided mode: may this note stand in bar i, and if not, why?
export function judgeWith({ check, openNotes }, ex, line, i, n) {
  const { mistakes, weak } = check(ex, line.map((old, k) => (k === i ? n : old)));
  const reasons = mistakes.filter((m) => isAbout(m, i));
  if (!reasons.length) {
    const open = openNotes(ex, line.map((old, k) => (k === i ? null : old)))[i];
    if (!open.some((o) => o.name === n.name)) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i });
  }
  return { allowed: reasons.length === 0, reasons, weak: weak.filter((m) => isAbout(m, i)) };
}

// Most readers find the treble clef easier, so everything that a violin can play is in the treble clef: its lowest note
// is G3. A voice that goes lower gets the clef that needs the fewest ledger lines, and always the bass clef once it has a note
// with four of them under the treble staff: D3 or lower.
export function bestClef(notes) {
  if (!notes.some((n) => n.midi < 55)) return 'treble';
  if (notes.some((n) => n.step <= 22)) return 'bass';
  const outside = (bottom, top) => notes.reduce((sum, n) => sum + Math.max(0, bottom - n.step, n.step - top), 0);
  return outside(18, 26) < outside(30, 38) ? 'bass' : 'treble'; // G2 to A3, E4 to F5
}

// The notes on offer: from the violin's low G (an octave lower for low lines)
// up to a few notes above the model answer.
export function rangeAround(answer) {
  const steps = answer.map((n) => n.step);
  const low = Math.min(...steps), high = Math.max(...steps);
  const spare = high - low >= 6 ? 2 : 3;
  const lowG = note(bestClef(answer) === 'bass' ? 'G2' : 'G3').step;
  return [fromStep(Math.min(lowG, low)).name, fromStep(high + spare).name];
}

// Without an answer, the notes on offer depend on the melody: a line above it can go a fifth or so higher than the melody,
// and a line below it as much lower.
export function rangeBeside(cantus, position) {
  const steps = cantus.map((n) => n.step), low = Math.min(...steps), high = Math.max(...steps);
  return rangeAround((position === 'above' ? [low + 2, high + 7] : [low - 7, high - 1]).map((step) => fromStep(step)));
}
export const rangeFor = ({ range, position }, cantus, answer) => range ?? (answer ? rangeAround(answer) : rangeBeside(cantus, position));

// ------------------------------------------- writing your own cantus firmus

// data: { id, notes, blank }. "notes" is a melody by Fux, "blank" lists the bars left for you, or is "all".
// Without notes nobody has written it before you. Then "home" is the home note, "bars" the number of bars, and "range" what is on offer.
export function makeMelody(data) {
  if (!data.notes) return { ...data, melody: true, answer: null, home: note(data.home), above: true };
  const answer = data.notes.map(note);
  const given = answer.map((n, i) => (data.blank !== 'all' && data.blank && !data.blank.includes(i + 1) ? n : null));
  return { ...data, melody: true, bars: answer.length, answer, given, home: answer[0], above: true, range: rangeAround(answer) };
}

// B flat belongs to Dorian and Lydian only, the melodies on D and on F.
const mayBeFlat = (ex) => !ex.signature && [1, 3].includes(ex.home.step % 7);

function noteMarks(ex, i, n) {
  const marks = [];
  const add = (id) => marks.push({ id, level: 'mistake', bar: i, home: ex.home });
  const last = ex.bars - 1;
  const outside = accidental(ex.signature, n);
  const isFlatB = mayBeFlat(ex) && n.alter === -1 && n.step % 7 === 6;
  if (outside && !isFlatB) add('sharpInMelody');
  if (i === 0 && n.midi !== ex.home.midi) add('melodyStart');
  if (i === last && n.midi !== ex.home.midi) add('melodyEnd');
  // "to" says that the mistake goes on into the last bar.
  if (i === last - 1 && Math.abs(n.step - ex.home.step) > 1) marks.push({ id: 'melodyCloseLeap', level: 'mistake', bar: i, to: last, home: ex.home });
  else if (i === last - 1 && (n.step !== ex.home.step + 1 || outside)) marks.push({ id: 'melodyClose', level: 'mistake', bar: i, to: last, home: ex.home });
  return marks;
}

function stepMarks(i, from, to) {
  const place = { bar: i, from: i - 1 };
  if (from.midi === to.midi) return [{ id: 'repeated', level: 'mistake', ...place }];
  const marks = [];
  const leap = leapMark(from, to);
  // In the melody itself Bellermann allows the octave only upwards. In an added line it is just unusual.
  if (leap) marks.push({ ...leap, ...(leap.id === 'octaveDown' && { level: 'mistake' }), ...place });
  if (from.alter === -1 && to.midi > from.midi) marks.push({ id: 'flatDown', level: 'weak', ...place });
  return marks;
}

export function check(ex, line) {
  const marks = [];
  line.forEach((n, i) => {
    if (!n) return;
    marks.push(...noteMarks(ex, i, n));
    if (i > 0 && line[i - 1]) marks.push(...stepMarks(i, line[i - 1], n));
  });
  const full = line.every(Boolean);
  marks.push(...shapeMarks(line, true));
  const chord = chordRun(line);
  if (chord) marks.push({ id: 'chord', level: 'weak', bar: chord.at(-1), bars: chord });
  if (full) {
    const pitches = [...line].sort((a, b) => a.midi - b.midi);
    const span = interval(pitches[0], pitches.at(-1));
    if (span.number > 8) marks.push({ id: 'wideRange', level: 'weak', bar: null, interval: span });
    if (line.slice(1).every((n, i) => Math.abs(n.step - line[i].step) === 1)) marks.push({ id: 'noLeaps', level: 'weak', bar: null });
  }
  return sortMarks(marks, full);
}

// The white keys, and B flat in Dorian and Lydian.
export function candidates(ex) {
  const [low, high] = ex.range.map((name) => note(name).step);
  const list = [];
  for (let step = low; step <= high; step++) {
    list.push(fromStep(step));
    if (step % 7 === 6 && mayBeFlat(ex)) list.push(fromStep(step, -1));
  }
  return list;
}

export function openNotes(ex, line) {
  const all = candidates(ex);
  return openPaths(
    line.map((_, i) => (line[i] ? [line[i]] : all).filter((n) => ok(noteMarks(ex, i, n)))),
    (i, a, b) => ok(stepMarks(i, a, b)),
  );
}

export const judge = (ex, line, i, n) => judgeWith({ check, openNotes }, ex, line, i, n);
