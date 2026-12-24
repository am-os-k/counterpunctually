// The rules of first species in three voices: a cantus firmus and two more lines, note against note.
// What the other species in three voices share with it is here too. The rules of second species are in trio2.js.
//
// The voices are "upper", "middle" and "lower". One of them is the cantus. "write" lists the ones that are yours, from
// the top down. Your notes are kept in one row: first all notes of the first of them, then all notes of the next.
// Such a place in the row is what the marks call "bar", as in shorter.js. "places" lists all your notes a mark is about.
// In second species "halves" names the voice with two notes in a bar. Then "half" is 0 for the first of them, 1 for the second.
// The words that explain each id are in content/en/trio.json.

import { note, fromStep, interval, inKey, accidental } from './music.js';
import { leapMark, shapeMarks, sortMarks, rangeAround } from './melody.js';
import { motion, raises, isRaisedLeadingNote } from './species1.js';
import { slotsOf } from './shorter.js';

export const VOICES = ['upper', 'middle', 'lower'];
const PAIRS = [[0, 1], [0, 2], [1, 2]];

export function makeExercise(data) {
  const voices = VOICES.map((name) => data.voices[name].map(note));
  const own = data.write.map((name) => VOICES.indexOf(name));
  const cantus = voices[VOICES.indexOf(data.firmus)];
  const { tracks, halves } = tracksOf(data);
  const slots = own.flatMap((voice) => tracks[voice].map((slot) => ({ ...slot, voice })));
  const starts = Object.fromEntries(own.map((voice) => [voice, slots.findIndex((s) => s.voice === voice)]));
  const ranges = Object.fromEntries(own.map((voice) => [voice, rangeAround(voices[voice])]));
  return { signature: 0, final: null, ...data, trio: true, voices, own, cantus, tracks, halves, home: cantus.at(-1), slots, starts, ranges, answer: own.flatMap((voice) => voices[voice]) };
}

// Where the notes of each voice stand: { bar, at, length }. The voice in halves may come in after a rest.
export function tracksOf({ voices, halves: name }) {
  const halves = VOICES.indexOf(name); // -1 when there is none
  const bars = voices[VOICES[halves === 0 ? 1 : 0]].length;
  const tracks = VOICES.map((each, voice) => (voice === halves ? slotsOf(bars, voices[each].length === 2 * bars - 2) : Array.from({ length: bars }, (_, bar) => ({ bar, at: 0, length: 1 }))));
  return { tracks, halves };
}

const lastBar = (ex) => ex.cantus.length - 1;
// Which note of its voice sounds in this half of the bar, or -1 where there is a rest.
const indexOf = (ex, voice, bar, half) => (voice !== ex.halves ? bar : 2 * bar + (bar < lastBar(ex) ? half : 0) - (ex.tracks[voice][0].at ? 1 : 0));
// Where that note stands in your row, or -1 when it is given.
export function placeOf(ex, voice, bar, half = 0) {
  const index = indexOf(ex, voice, bar, half);
  return ex.own.includes(voice) && index >= 0 ? ex.starts[voice] + index : -1;
}
// The three notes that sound together, from the top down. What you haven't written is null.
export const chordAt = (ex, line, bar, half = 0) => VOICES.map((_, voice) => (ex.own.includes(voice) ? line[placeOf(ex, voice, bar, half)] : ex.voices[voice][indexOf(ex, voice, bar, half)]) ?? null);
// The lowest note of a full bar. While notes are missing, the lower voice counts, if it is there.
export const bassOf = (chord) => (chord.every(Boolean) ? chord.reduce((a, b) => (b.midi <= a.midi ? b : a)) : chord[2]);

// What the three notes make together: "triad" (third and fifth), "sixth" (third and sixth), or what is missing.
export function chordKind(chord) {
  const bass = bassOf(chord);
  const has = new Set(chord.map((n) => interval(bass, n).simple));
  if (has.has(3) && has.has(5)) return 'triad';
  if (has.has(3) && has.has(6)) return 'sixth';
  return has.has(3) || has.has(6) ? 'thin' : 'bare';
}

// For the score: under each upper voice its interval with the lowest note, and how it moves against the lower voice.
// chords(bar, half) gives the notes. isWrong(voice, bar) says which arrows turn red, isBad(voice, bar, half) which intervals
// are more than a dissonance in passing. "slots" says where the intervals stand.
export const rowsOf = (tracks, halves, chords, isWrong, isBad = () => false) => [0, 1].map((voice) => ({
  slots: tracks[[voice, 2].includes(halves) ? halves : voice],
  labels: tracks[[voice, 2].includes(halves) ? halves : voice].map(({ bar, at }) => {
    const chord = chords(bar, at * 2), bass = bassOf(chord);
    if (!bass || !chord[voice] || bass === chord[voice]) return null;
    const iv = interval(bass, chord[voice]);
    return halves >= 0 && iv.kind === 'dissonant' && !isBad(voice, bar, at * 2) ? { ...iv, kind: 'passing' } : iv;
  }),
  motions: tracks[voice === halves ? 2 : voice].map((_, bar) => {
    const from = bar && chords(bar - 1, 1), chord = chords(bar, 0);
    if (!from || ![from, chord].every((c) => c[voice] && c[2])) return null;
    const way = (v) => Math.sign(chord[v].midi - from[v].midi);
    return { upper: way(voice), lower: way(2), wrong: isWrong(voice, bar) };
  }),
}));

const isHome = (ex, n) => n.step % 7 === ex.home.step % 7 && !accidental(ex.signature, n);
// The major third above the home note, where the mode has a minor one.
const isRaisedThird = (ex, n) => accidental(ex.signature, n) === 1 && (n.midi - ex.home.midi + 120) % 12 === 4;

// ---------------------------------------------------------------- one bar

// The place a mark is shown at: the shorter note, if it is about one.
export const main = (ex, places) => places.find((p) => ex.slots[p].voice === ex.halves) ?? places[0];

export function barMarks(ex, bar, chord, half = 0) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => placeOf(ex, v, bar, half)).filter((p) => p >= 0);
    if (places.length) marks.push({ id, level, bar: main(ex, places), places, voices, ...more });
  };
  const last = lastBar(ex), full = chord.every(Boolean);
  const bass = bassOf(chord), low = chord.lastIndexOf(bass);

  chord.forEach((n, v) => {
    if (!n) return;
    const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
    if (accidental(ex.signature, n) && !isRaisedLeadingNote(ex, n) && !flatB && !(bar === last && isRaisedThird(ex, n))) add(raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake', [v]);
  });

  chord.forEach((n, v) => n && bar !== last - 1 && isRaisedLeadingNote(ex, n) && add('earlyLeadingNote', 'weak', [v]));
  if (bass) {
    if ((bar === 0 || bar === last) && !isHome(ex, bass)) add(bar ? 'trioEnd' : 'trioStart', 'mistake', [low]);
    chord.forEach((n, v) => {
      if (!n || v === low) return;
      const iv = interval(bass, n);
      const more = { interval: iv };
      if (iv.kind === 'dissonant') return add(iv.simple === 4 && iv.quality === 'P' ? 'trioFourth' : 'trioDissonance', 'mistake', [v, low], more);
      if (bar === 0 && iv.simple === 6) add('trioStart', 'mistake', [v, low], more);
      if (bar === last && iv.simple === 6) add('trioEnd', 'mistake', [v, low], more);
      if (bar === last && iv.simple === 3 && iv.quality === 'm') add('trioMinorEnd', 'mistake', [v], more);
      if (bar === last && isRaisedThird(ex, n) && ex.final !== 'E') add('trioRaisedEnd', 'weak', [v]);
    });
  }
  for (const [a, b] of PAIRS) {
    if (!chord[a] || !chord[b]) continue;
    const iv = interval(chord[a], chord[b]);
    // The notes over the bass may form a fourth or a tritone, but not a second or seventh.
    if (iv.kind === 'dissonant' && ![4, 5].includes(iv.simple) && (!bass || (a !== low && b !== low))) add('trioClash', 'mistake', [a, b], { interval: iv });
    if (chord[a].midi < chord[b].midi) add('trioCrossing', 'weak', [a, b]);
    else if (iv.number === 1 && bar > 0 && bar < last) add('trioUnison', 'weak', [a, b]);
    if (a === 0 && b === 1 && iv.number > 10) add('trioApart', 'weak', [a, b], { interval: iv });
    if ([a, b].every((v) => isRaisedLeadingNote(ex, chord[v]))) add('trioLeadingTwice', 'mistake', [a, b]);
  }
  if (!full) return marks;

  // The close: one voice steps down to the home note, another steps up to it.
  if (bar === last - 1) {
    const { home } = ex;
    const fromBelow = chord.some((n) => n.step % 7 === (home.step + 6) % 7 && (!raises(ex) || isRaisedLeadingNote(ex, n)));
    const fromAbove = chord.some((n) => n.step % 7 === (home.step + 1) % 7);
    if (!fromBelow || !fromAbove) add('trioClose', 'mistake', ex.own);
  }
  if (bar > 0 && bar < last - 1 && chordKind(chord) === 'bare') add('trioBare', 'weak', ex.own);
  return marks;
}

// ------------------------------------------- from one bar to the next

// The marks belong to the bar you arrive in.
export function moveMarks(ex, bar, from, to) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => placeOf(ex, v, bar)).filter((p) => p >= 0);
    if (places.length) marks.push({ id, level, bar: main(ex, places), from: main(ex, places) - 1, places: places.flatMap((p) => [p, p - 1]), voices, ...more });
  };
  const there = (v) => from[v] && to[v];
  const steps = (v) => to[v].step - from[v].step;

  for (const [a, b] of PAIRS) {
    if (!there(a) || !there(b)) continue;
    const after = interval(to[a], to[b]);
    if (after.kind !== 'perfect') continue;
    const before = interval(from[a], from[b]);
    const same = before.kind === 'perfect' && before.simple === after.simple;
    const how = motion(from[a], to[a], from[b], to[b]);
    if (how === 'contrary' && same) add('trioTwice', 'weak', [a, b], { interval: after });
    if (how !== 'similar' && how !== 'parallel') continue;
    if (same) add('trioParallel', 'mistake', [a, b], { interval: after });
    else if (b !== 2) add('trioHiddenUpper', 'weak', [a, b], { interval: after });
    // The bass leaps a fourth or fifth and the other voice takes a small step. At the close that is how it should be.
    // After an octave leap it is still the same note, so that counts as a small step too (Fux, p. 97).
    else if ((Math.abs(steps(b)) >= 3 && Math.abs(steps(a)) <= 2) || Math.abs(steps(a)) === 7) { if (bar < lastBar(ex)) add('trioHiddenBass', 'weak', [a, b], { interval: after }); }
    else add('trioHidden', 'mistake', [a, b], { interval: after });
  }

  const ways = [0, 1, 2].map((v) => (there(v) ? Math.sign(steps(v)) : 0));
  // Into a sixth chord it can go well, as long as the upper two don't end up a fifth apart.
  if (ways[0] && ways.every((w) => w === ways[0]) && (chordKind(to) !== 'sixth' || interval(to[1], to[0]).simple === 5)) add('trioAllSame', 'weak', ex.own);

  for (const v of ex.own) {
    if (!there(v)) continue;
    const leap = leapMark(from[v], to[v]);
    // Fux himself writes a minor sixth down here, and goes from B flat to B.
    if (leap?.id === 'sixthDown') add('trioSixthDown', 'weak', [v]);
    else if (leap?.id === 'chromaticStep') add('trioChromatic', 'weak', [v]);
    else if (leap) add(leap.id, leap.level, [v], { interval: leap.interval });
    if (isRaisedLeadingNote(ex, from[v]) && to[v].midi !== from[v].midi + 1) add('leadingNoteUp', 'mistake', [v]);
    if (accidental(ex.signature, from[v]) === -1 && to[v].midi > from[v].midi) add('flatDown', 'weak', [v]);
  }
  return marks;
}

// --------------------------------------------------- the lines as a whole

export function lineMarks(ex, line) {
  const marks = [], bars = ex.cantus.length;
  ex.own.forEach((v) => {
    const shift = ex.starts[v];
    for (const m of shapeMarks(line.slice(shift, shift + ex.tracks[v].length))) {
      // A bass has to leap, and it may stay where it is: Fux repeats a low note up to four times.
      if (v === 2 && ['manyLeaps', 'twoLeaps', 'sameNote', 'twoPeaks', 'leapNotTurned'].includes(m.id)) continue;
      if (m.id === 'sameNote') continue;
      marks.push({ ...m, bar: m.bar === null ? null : m.bar + shift, bars: m.bars?.map((b) => b + shift), voices: [v] });
    }
  });
  const isFull = (bar) => [0, 1].map((half) => chordAt(ex, line, bar, half)).some((chord) => chord.every(Boolean) && ['triad', 'sixth'].includes(chordKind(chord)));
  if (ex.cantus.filter((_, bar) => isFull(bar)).length < bars / 3) marks.push({ id: 'trioThin', level: 'weak', bar: null });
  return marks;
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty places are null.
export function check(ex, line) {
  const chords = ex.cantus.map((_, bar) => chordAt(ex, line, bar));
  const marks = chords.flatMap((chord, bar) => [...barMarks(ex, bar, chord), ...(bar ? moveMarks(ex, bar, chords[bar - 1], chord) : [])]);
  const full = line.every(Boolean);
  if (full && !ex.part) marks.push(...lineMarks(ex, line));
  return inOrder(ex, sortMarks(marks, full));
}

// Bar by bar, and what is about the whole line at the end.
export function inOrder(ex, result) {
  const when = (m) => (m.bar === null ? Infinity : ex.slots[m.bar].bar + ex.slots[m.bar].at);
  for (const list of [result.mistakes, result.weak]) list.sort((a, b) => (when(a) === when(b) ? 0 : when(a) - when(b)));
  return result;
}

// Every note that may be offered in this voice: the notes of the key, B flat and the raised notes of the close.
export function candidates(ex, i = 0) {
  const [low, high] = ex.ranges[ex.slots[i].voice].map((name) => note(name).step);
  const last = ex.slots[i].bar === lastBar(ex);
  const list = [];
  for (let step = low; step <= high; step++) {
    const plain = inKey(ex.signature, step);
    list.push(plain);
    if (!ex.signature && step % 7 === 6) list.push(fromStep(step, -1));
    const raised = plain.alter < 1 && fromStep(step, plain.alter + 1);
    if (raised && (isRaisedLeadingNote(ex, raised) || (last && isRaisedThird(ex, raised)))) list.push(raised);
  }
  return list;
}

export const fine = (marks) => !marks.some((m) => m.level === 'mistake');

// The notes that can stand in this place, so that the rest can still be completed without a mistake.
// It tries every pair of notes in every bar, from both ends towards this place.
export function openAt(ex, line, i) {
  const bars = ex.cantus.length, here = ex.slots[i].bar;
  const options = ex.cantus.map((_, bar) => {
    let chords = [ex.voices.map((notes, v) => (ex.own.includes(v) ? null : notes[bar]))];
    for (const v of ex.own) {
      const place = placeOf(ex, v, bar);
      const notes = line[place] ? [line[place]] : candidates(ex, place);
      chords = chords.flatMap((chord) => notes.map((n) => chord.map((old, k) => (k === v ? n : old))));
    }
    return chords.filter((chord) => fine(barMarks(ex, bar, chord)));
  });
  for (let bar = 1; bar <= here; bar++) options[bar] = options[bar].filter((to) => options[bar - 1].some((from) => fine(moveMarks(ex, bar, from, to))));
  for (let bar = bars - 2; bar >= here; bar--) options[bar] = options[bar].filter((from) => options[bar + 1].some((to) => fine(moveMarks(ex, bar + 1, from, to))));
  const found = new Map(options[here].map((chord) => [chord[ex.slots[i].voice].name, chord[ex.slots[i].voice]]));
  return [...found.values()].sort((a, b) => a.midi - b.midi);
}

// Guided mode: may this note stand here, and if not, why?
export const judge = (ex, line, i, n) => judgeWith({ check, openAt }, ex, line, i, n);
export function judgeWith({ check, openAt }, ex, line, i, n) {
  const { mistakes, weak } = check(ex, line.map((old, k) => (k === i ? n : old)));
  const near = (m) => m.places?.includes(i);
  const reasons = mistakes.filter(near);
  if (!reasons.length && !openAt(ex, line.map((old, k) => (k === i ? null : old)), i).some((o) => o.name === n.name)) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i, places: [i] });
  return { allowed: !reasons.length, reasons, weak: weak.filter(near) };
}
