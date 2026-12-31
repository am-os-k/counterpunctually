// The rules of first species in three voices: a cantus firmus and two more lines, note against note.
// What the other species in three voices share with it is here too. The rules of second species are in trio2.js.
//
// The voices are "upper", "middle" and "lower". One of them is the cantus. "write" lists the ones that are yours, from
// the top down. Your notes are kept in one row: first all notes of the first of them, then all notes of the next.
// Such a place in the row is what the marks call "bar", as in shorter.js. "places" lists all your notes a mark is about.
// "trio" is the species. From the second on, "moving" names the voice with more than one note in a bar. "at" is a moment in
// a bar, as a part of it: 0 is the first beat, 0.5 the middle.
// The words that explain each id are in content/en/trio.json.
//
// Four voices are called "first", "second", "third" and "fourth", from the top down. Everything here works for them too,
// except the rules themselves (barMarks, moveMarks, lineMarks and openAt). Those are in quartet.js.

import { note, fromStep, interval, inKey, accidental, contradicts } from './music.js';
import { leapMark, shapeMarks, sortMarks, rangeAround, isAbout } from './melody.js';
import { motion, sameWay, perfectAgain, raises, isRaisedLeadingNote } from './species1.js';
import { slotsOf } from './shorter.js';
import { slotsFrom, plainRhythm, tiesOf } from './rhythm.js';

export const TWO = ['upper', 'lower']; // both yours, in js/free.js and js/imitation.js
export const VOICES = ['upper', 'middle', 'lower'];
export const FOUR = ['first', 'second', 'third', 'fourth'];
export const namesOf = (voices) => (FOUR.some((name) => name in voices) ? FOUR : VOICES);
const PAIRS = [[0, 1], [0, 2], [1, 2]];

// How far a voice of yours goes when there is no answer to show it.
const ROOM = { upper: ['C4', 'F5'], middle: ['G3', 'C5'], lower: ['E2', 'C4'], first: ['C4', 'G5'], second: ['G3', 'C5'], third: ['C3', 'G4'], fourth: ['E2', 'C4'] };

export function makeExercise(data) {
  const names = namesOf(data.voices);
  const voices = names.map((name) => data.voices[name]?.map(note) ?? null); // yours are missing when there is no answer: see practice.js
  const own = data.write.map((name) => names.indexOf(name));
  const cantus = voices[names.indexOf(data.firmus)];
  const { tracks, moving } = tracksOf(data);
  const slots = own.flatMap((voice) => tracks[voice].map((slot) => ({ ...slot, voice })));
  const starts = Object.fromEntries(own.map((voice) => [voice, slots.findIndex((s) => s.voice === voice)]));
  const ranges = Object.fromEntries(own.map((voice) => [voice, voices[voice] ? rangeAround(voices[voice]) : ROOM[names[voice]]]));
  return { signature: 0, final: null, ...data, trio: data.trio ?? 1, names, voices, own, cantus, tracks, moving, home: cantus.at(-1), slots, starts, ranges, answer: own.every((voice) => voices[voice]) ? own.flatMap((voice) => voices[voice]) : null };
}

// Notes in a bar for the voice that moves, in each species.
const countOf = (trio) => (trio === 3 ? 4 : 2);

// Where the notes of each voice stand: { bar, at, length }. The voice that moves may come in after a rest.
// In fifth species its notes have the lengths that "rhythm" says, and "start" when it comes in: see rhythm.js.
// Fux sometimes gives a voice of whole notes two halves in a bar, or the moving voice one whole note at the close. Then
// "divided" has the rhythm of the first, and "rhythm" that of the second. An "h" by itself in the first bar comes after a rest.
export function tracksOf({ voices, trio, moving: name, rhythm, start, rest, divided = {} }) {
  const names = namesOf(voices), moving = names.indexOf(name), count = countOf(trio); // -1 when there is none
  const bars = names.map((each) => each !== name && !divided[each] && voices[each]?.length).find(Boolean);
  const inMotion = (each) => (trio === 5 || rhythm ? slotsFrom(rhythm ?? plainRhythm(bars), start) : slotsOf(bars, rest ?? voices[each].length === count * (bars - 1), count));
  const tracks = names.map((each, voice) => (voice === moving ? inMotion(each) : divided[each] ? slotsFrom(divided[each], divided[each].startsWith('h ') ? undefined : 0) : Array.from({ length: bars }, (_, bar) => ({ bar, at: 0, length: 1 }))));
  return { tracks, moving };
}

// The same exercise with other places for your notes. In fifth species they change while you write.
const placed = new WeakMap();
export function withPlaces(ex, slots) {
  if (slots === ex.slots) return ex;
  if (!placed.has(slots)) {
    const tracks = ex.tracks.map((track, voice) => (ex.own.includes(voice) ? slots.filter((s) => s.voice === voice) : track));
    placed.set(slots, { ...ex, slots, tracks, starts: Object.fromEntries(ex.own.map((voice) => [voice, slots.findIndex((s) => s.voice === voice)])) });
  }
  return placed.get(slots);
}

export const lastBar = (ex) => ex.cantus.length - 1;
// Which note of its voice sounds at this moment, or -1 where there is a rest.
function indexOf(ex, voice, bar, at) {
  if (voice !== ex.moving && !ex.divided?.[ex.names[voice]]) return bar;
  if (voice !== ex.moving || ex.rhythm || ex.trio === 5) return ex.tracks[voice].findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at));
  const count = countOf(ex.trio);
  return count * bar + (bar < lastBar(ex) ? Math.floor(at * count) : 0) - (ex.tracks[voice][0].at ? 1 : 0);
}
// Where that note stands in your row, or -1 when it is given.
export function placeOf(ex, voice, bar, at = 0) {
  const index = indexOf(ex, voice, bar, at);
  return ex.own.includes(voice) && index >= 0 ? ex.starts[voice] + index : -1;
}
// Is this place the second half of a note that is held over the bar line? In fifth species it can also be a part of a
// longer note inside the bar.
export function isHeld(ex, line, i) {
  if (ex.trio === 5) return ex.slots[i].voice === ex.moving && tiesOf(ex.slots, line)[i];
  const slot = ex.slots[i];
  return slot.voice === ex.moving && slot.at === 0 && slot.bar > 0 && Boolean(line[i]) && line[i - 1]?.midi === line[i].midi && slot.length < 1;
}
// The notes that sound together, from the top down. What you haven't written is null.
export const chordAt = (ex, line, bar, at = 0) => ex.names.map((_, voice) => (ex.own.includes(voice) ? line[placeOf(ex, voice, bar, at)] : ex.voices[voice][indexOf(ex, voice, bar, at)]) ?? null);
// The lowest note of a full bar. While notes are missing, the last one counts, if it is there.
export const bassOf = (chord) => (chord.every(Boolean) ? chord.reduce((a, b) => (b.midi <= a.midi ? b : a)) : chord.at(-1));

// What the notes make together: "triad" (third and fifth), "sixth" (third and sixth), or what is missing.
export function chordKind(chord) {
  const bass = bassOf(chord);
  const has = new Set(chord.map((n) => interval(bass, n).simple));
  if (has.has(3) && has.has(5)) return 'triad';
  if (has.has(3) && has.has(6)) return 'sixth';
  return has.has(3) || has.has(6) ? 'thin' : 'bare';
}

const LATE = 0.99; // the end of a bar

// For the score: under each voice but the last its interval with the lowest note, and how it moves against the last voice.
// chords(bar, at) gives the notes. isWrong(voice, bar) says which arrows turn red, isBad(voice, bar, at) which intervals
// are more than a dissonance in passing. "slots" says where the intervals stand.
export const rowsOf = (tracks, moving, chords, isWrong, isBad = () => false, low = tracks.length - 1) => tracks.slice(0, -1).map((_, voice) => ({
  slots: tracks[[voice, low].includes(moving) ? moving : voice],
  labels: tracks[[voice, low].includes(moving) ? moving : voice].map(({ bar, at }) => {
    const chord = chords(bar, at), bass = bassOf(chord);
    if (!bass || !chord[voice] || bass === chord[voice]) return null;
    const iv = interval(bass, chord[voice]);
    return moving >= 0 && iv.kind === 'dissonant' && !isBad(voice, bar, at) ? { ...iv, kind: 'passing' } : iv;
  }),
  motions: Array.from({ length: tracks[low].at(-1).bar + 1 }, (_, bar) => {
    const from = bar && chords(bar - 1, LATE), chord = chords(bar, 0);
    if (!from || ![from, chord].every((c) => c[voice] && c[low])) return null;
    const way = (v) => Math.sign(chord[v].midi - from[v].midi);
    return { upper: way(voice), lower: way(low), wrong: isWrong(voice, bar) };
  }),
}));

// The half step below the home note, whether it is raised or in the key.
export const leadsHome = (ex, n) => (ex.home.midi - n.midi + 120) % 12 === 1;
export const isHome = (ex, n) => n.step % 7 === ex.home.step % 7 && !accidental(ex.signature, n);
// The major third above the home note, where the mode has a minor one.
export const isRaisedThird = (ex, n) => accidental(ex.signature, n) === 1 && (n.midi - ex.home.midi + 120) % 12 === 4;
// It belongs in the last chord. In fifth species and in four voices Fux also begins with it in Phrygian (pp. 113-114, 119).
export const mayRaise = (ex, bar) => bar === lastBar(ex) || ((ex.trio === 5 || ex.names === FOUR) && ex.final === 'E' && bar === 0);

// ---------------------------------------------------------------- one bar

// The place a mark is shown at: the shorter note, if it is about one.
export const main = (ex, places) => places.find((p) => ex.slots[p].voice === ex.moving) ?? places[0];

export function barMarks(ex, bar, chord, at = 0) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => placeOf(ex, v, bar, at)).filter((p) => p >= 0);
    if (places.length) marks.push({ id, level, bar: main(ex, places), places, voices, ...more });
  };
  const last = lastBar(ex), full = chord.every(Boolean);
  const bass = bassOf(chord), low = chord.lastIndexOf(bass);

  chord.forEach((n, v) => {
    if (!n) return;
    const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
    if (accidental(ex.signature, n) && !isRaisedLeadingNote(ex, n) && !flatB && !(mayRaise(ex, bar) && isRaisedThird(ex, n))) add(raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake', [v]);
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

// A cross relation: one voice has just had B, and now another one has B flat. In two or three voices none of the old answers has one.
// In four voices Fux writes it three times (Figs. 169, 170 and 203).
export function crossMarks(ex, bar, from, to, id = 'crossRelation', level = 'mistake') {
  for (let a = 0; a < from.length; a++) for (let b = 0; b < to.length; b++) {
    if (a === b || !contradicts(from[a], to[b])) continue;
    const own = [placeOf(ex, a, bar) - 1, placeOf(ex, b, bar)].filter((_, k) => ex.own.includes([a, b][k]));
    if (!own.length) continue;
    const there = placeOf(ex, ex.own.includes(b) ? b : a, bar);
    return [{ id, level, bar: there, from: there - 1, places: own, own, voices: [a, b].sort(), first: from[a], then: to[b] }]; // once is enough
  }
  return [];
}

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
    const same = perfectAgain(before, after);
    const how = motion(from[a], to[a], from[b], to[b]);
    if (how === 'contrary' && same) add('trioTwice', 'weak', [a, b], { interval: after });
    if (!sameWay(how)) continue;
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
  return [...marks, ...crossMarks(ex, bar, from, to)];
}

// The leaps and the raised notes of one voice, inside a bar. moveMarks does this from bar to bar.
export function leapMarks(ex, voice, from, to) {
  const marks = [];
  const leap = leapMark(from, to);
  const id = { sixthDown: 'trioSixthDown', chromaticStep: 'trioChromatic' }[leap?.id];
  if (leap) marks.push({ id: id ?? leap.id, level: id ? 'weak' : leap.level, interval: leap.interval, voices: [voice] });
  if (isRaisedLeadingNote(ex, from) && to.midi !== from.midi + 1) marks.push({ id: 'leadingNoteUp', level: 'mistake', voices: [voice] });
  if (!ex.signature && from.alter === -1 && to.midi > from.midi) marks.push({ id: 'flatDown', level: 'weak', voices: [voice] });
  return marks;
}

// --------------------------------------------------- the lines as a whole

// What is about the shape of each of your lines.
export function voiceMarks(ex, line) {
  const marks = [];
  ex.own.forEach((v) => {
    // For the shape of the line a note that is held over counts once.
    const places = ex.tracks[v].map((_, k) => ex.starts[v] + k).filter((i) => ex.trio < 4 || !isHeld(ex, line, i));
    for (const m of shapeMarks(places.map((i) => line[i]))) {
      // A bass has to leap, and it may stay where it is: Fux repeats a low note up to four times.
      if (v === ex.names.length - 1 && ['manyLeaps', 'twoLeaps', 'sameNote', 'twoPeaks', 'leapNotTurned'].includes(m.id)) continue;
      if (m.id === 'sameNote') continue;
      marks.push({ ...m, bar: m.bar === null ? null : places[m.bar], bars: m.bars?.map((b) => places[b]), voices: [v] });
    }
  });
  return marks;
}

export function lineMarks(ex, line) {
  const marks = voiceMarks(ex, line), bars = ex.cantus.length;
  if (!line.every((n, i) => n || ex.slots?.[i].rest)) return marks;
  const isFull = (bar) => [0, 0.25, 0.5].map((at) => chordAt(ex, line, bar, at)).some((chord) => chord.every(Boolean) && ['triad', 'sixth'].includes(chordKind(chord)));
  if (ex.cantus.filter((_, bar) => isFull(bar)).length < bars / 3) marks.push({ id: 'trioThin', level: 'weak', bar: null });
  return marks;
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty places are null.
export function check(ex, line) {
  const chords = ex.cantus.map((_, bar) => chordAt(ex, line, bar));
  const marks = chords.flatMap((chord, bar) => [...barMarks(ex, bar, chord), ...(bar ? moveMarks(ex, bar, chords[bar - 1], chord) : [])]);
  const full = line.every(Boolean);
  if (!ex.part) marks.push(...lineMarks(ex, line));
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
  const list = [];
  for (let step = low; step <= high; step++) {
    const plain = inKey(ex.signature, step);
    list.push(plain);
    if (!ex.signature && step % 7 === 6) list.push(fromStep(step, -1));
    const raised = plain.alter < 1 && fromStep(step, plain.alter + 1);
    if (raised && (isRaisedLeadingNote(ex, raised) || (mayRaise(ex, ex.slots[i].bar) && isRaisedThird(ex, raised)))) list.push(raised);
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
  // A note may stand here if the exercise can still be finished with it. A fourth with the lowest voice so far is fine, for
  // example, when a voice that is still to come can go below it.
  const possible = openAt(ex, line.map((old, k) => (k === i ? null : old)), i).some((o) => o.name === n.name);
  const reasons = possible ? [] : mistakes.filter(near);
  if (!possible && !reasons.length) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i, places: [i] });
  return { allowed: !reasons.length, reasons, weak: weak.filter((m) => isAbout(m, i)) };
}
