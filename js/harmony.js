// Figured bass and chorales: four voices over a bass that says with figures which chord belongs to each beat.
//
// An exercise is one line of a chorale by Bach, up to the pause. "voices" has all four as Bach wrote them, each like
// "D5:q | A4:q D5:q. E5:e". The letters are w, h, q, e and s for a whole, half, quarter, eighth and sixteenth note, "." makes
// it half as long again. Bars are only there to read it more easily: "time" is the number of quarters in one, and "upbeat"
// the number of quarters before the first bar line.
// "figures" has a word for each beat: "." for none, or "6", "#", "65" with a sign before the figure it belongs to: "#6".
// After "/" comes a figure in the second half of the beat. It is shown, but it asks nothing of your notes.
// "write" lists the voices that are yours. You write one note for each beat, or a longer one where the given voices rest
// on their notes. Bach's own voices move more freely, so his line has places of its own: "answerSlots".
// With "whole" your voices have his places, to look at them or to repair a mistake that was put in.
//
// For the app this is an exercise in four voices, so it has the shape that trio.js describes. Places are { bar, at, length },
// in parts of a whole note, and "timeOf" says when that is. The words are in content/en/harmony.json.
//
// What Bach does himself decides what is a mistake here. See tests/harmony.test.js.

import { note, fromStep, interval, inKey, accidental } from './music.js';
import { sortMarks, isAbout } from './melody.js';
import { FOUR, inOrder } from './trio.js';

const CELLS = 16; // sixteenth notes in a whole note
const QUARTER = 4;
const LETTERS = { w: 16, h: 8, q: 4, e: 2, s: 1 };
const SIZES = [16, 12, 8, 6, 4, 3, 2, 1]; // what can be written as one note
const PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
const BASS = 3;
// How far the voices usually go in Bach's chorales.
const ROOM = { first: ['D4', 'G5'], second: ['G3', 'D5'], third: ['C3', 'G4'], fourth: ['D2', 'D4'] };

// "D4:q E4:e" -> [{ n, start, end }], counted in sixteenths from the first note.
export function read(score) {
  let cell = 0;
  return score.replaceAll('|', ' ').trim().split(/\s+/).map((word) => {
    const [, name, letter, dot] = /^([A-G][#b]?\d):([whqes])(\.?)$/.exec(word);
    const start = cell;
    cell += LETTERS[letter] * (dot ? 1.5 : 1);
    return { n: note(name), start, end: cell };
  });
}

// ------------------------------------------------------------ the figures

const SIGNS = { '#': 1, n: 0, b: -1 };
// "#6" or "65" or "#" -> [{ number, alter }]. A sign by itself belongs to the third.
export function figuresIn(word) {
  return word === '.' ? [] : [...word.matchAll(/([#nb]?)(\d)|([#nb])/g)].map(([, sign, number, alone]) => (alone ? { number: 3, alter: SIGNS[alone], alone: true } : { number: Number(number), ...(sign && { alter: SIGNS[sign] }) }));
}
// What the figures leave out, because every player knew it.
const COMPLETE = [[[5, 6], [3]], [[3, 4], [6]], [[2], [4, 6]], [[4, 6], []], [[4], [5]], [[6], [3]], [[7], [3, 5]]];

// The chord that the figures ask for over this bass note: a note for each number, the bass itself first.
export function chordOver(bass, word, signature = 0) {
  const figures = figuresIn(word), numbers = figures.map((f) => f.number);
  const more = COMPLETE.find(([given]) => given.every((number) => numbers.includes(number)))?.[1] ?? [3, 5];
  const all = [...new Set([...numbers, ...more])].filter((number) => number !== 8).sort();
  const notes = all.map((number) => {
    const step = bass.step + number - 1, alter = figures.find((f) => f.number === number)?.alter;
    return { number, n: alter === undefined ? inKey(signature, step) : fromStep(step, alter) };
  });
  return { bass, word, notes: [{ number: 1, n: bass }, ...notes], sixth: numbers.includes(6) && all.length === 2, tense: tenseIn(all) };
}
// The dissonances among these numbers, which have to go down a step: a suspended fourth or ninth, a seventh, and what
// becomes of the seventh when another note of the chord is in the bass. With a 2 it is the bass itself.
function tenseIn(all) {
  const has = (...numbers) => numbers.every((number) => all.includes(number));
  return [has(9) && 9, has(7) && 7, has(5, 6) && 5, has(3, 4, 6) && 3, has(4) && !has(6) && !has(2) && 4].filter(Boolean);
}
export const HELD = [4, 9]; // these are only there because the voice hasn't moved yet
const letterOf = (n) => n.step % 7;
const inChord = (chord, n) => chord.notes.find((c) => letterOf(c.n) === letterOf(n));
// The number of this note, when it is one of the dissonances of the chord.
const tension = (chord, n) => chord.notes.find((c) => chord.tense.includes(c.number) && c.n.alter === n.alter && letterOf(c.n) === letterOf(n))?.number;
const fits = (chord, n) => inChord(chord, n)?.n.alter === n.alter;

// ----------------------------------------------------------- the exercise

export function makeExercise(data) {
  const span = data.time * QUARTER, begin = data.upbeat ? span - data.upbeat * QUARTER : 0; // where in its bar the line begins
  const sung = FOUR.map((name) => read(data.voices[name]).map((r) => ({ ...r, start: r.start + begin, end: r.end + begin })));
  const end = sung[0].at(-1).end, bars = Math.ceil(end / span);
  // A note as it is written: in pieces, where it goes over a bar line or has a length that no single note has.
  const pieces = (notes) => notes.flatMap(({ n, start, end }) => {
    const list = [];
    for (let cell = start; cell < end;) {
      const size = SIZES.find((s) => s <= Math.min(end, (Math.floor(cell / span) + 1) * span) - cell);
      list.push({ n, slot: { bar: Math.floor(cell / span), at: (cell % span) / CELLS, length: size / CELLS, ...(cell > start && { tied: true }) } });
      cell += size;
    }
    return list;
  });
  const written = sung.map(pieces);
  const own = data.write.map((name) => FOUR.indexOf(name)).sort();

  // The chord of each beat. Where the bass stays, or plays the same note again without a new figure, the chord stays as well.
  const words = data.figures.split(/\s+/).map((word) => word.split('/'));
  const beats = [];
  words.forEach(([word], i) => {
    const start = begin + i * QUARTER, low = heardAt(sung[BASS], start);
    beats.push({ start, chord: word === '.' && i && beats[i - 1].chord.bass.midi === low.n.midi ? beats[i - 1].chord : chordOver(low.n, word, data.signature) });
  });
  // Your notes: one for each beat, and one for several beats where nothing else moves.
  const attacks = new Set(sung.flatMap((notes, v) => (own.includes(v) ? [] : notes.map((r) => r.start))));
  const places = [];
  beats.forEach(({ start }, i) => {
    const still = i && ![...attacks].some((cell) => cell >= start && cell < start + QUARTER) && words[i][0] === '.' && start % span;
    if (still) places.at(-1).end += QUARTER;
    else places.push({ start, end: start + QUARTER });
  });
  const mine = pieces(places).map(({ slot }) => slot);
  const answerSlots = own.flatMap((voice) => written[voice].map(({ slot }) => ({ ...slot, voice })));
  const slots = data.whole ? answerSlots : own.flatMap((voice) => mine.map((slot) => ({ ...slot, voice })));
  const answer = own.flatMap((voice) => written[voice].map(({ n }) => n));
  const [tonic, mode] = data.key.split(' ');
  return {
    signature: 0, ...data, trio: 1, harmony: true, names: FOUR, own, moving: -1, mode, tonic: note(tonic + '4'),
    span: data.time / 4, begin: begin / CELLS, end: end / CELLS, beats, sung,
    home: note(tonic + '4'), final: tonic, cantus: Array(bars).fill(sung[BASS].at(-1).n),
    figured: words.flatMap(([word, later], i) => [[word, 0], [later, 2]].flatMap(([w, by]) => (w && w !== '.' ? { ...placeAt(begin + i * QUARTER + by, span), figures: figuresIn(w) } : []))),
    voices: written.map((list) => list.map(({ n }) => n)), slots, answer, answerSlots,
    ...layOut(written.map((list) => list.map(({ slot }) => slot)), own, slots),
    ranges: Object.fromEntries(own.map((v) => [v, rangeOf([...ROOM[FOUR[v]].map(note), ...sung[v].map((r) => r.n)])])),
  };
}
const rangeOf = (notes) => [notes.reduce((a, b) => (b.step < a.step ? b : a)).name, notes.reduce((a, b) => (b.step > a.step ? b : a)).name];
const placeAt = (cell, span) => ({ bar: Math.floor(cell / span), at: (cell % span) / CELLS });
const layOut = (tracks, own, slots) => ({
  tracks: tracks.map((track, v) => (own.includes(v) ? slots.filter((s) => s.voice === v) : track)),
  starts: Object.fromEntries(own.map((v) => [v, slots.findIndex((s) => s.voice === v)])),
});

// When a place comes, in whole notes from the beginning of the first bar, whole or not.
export const timeOf = (ex, { bar, at }) => bar * ex.span + at;
export const cellAt = (ex, i) => cellOf(ex, ex.slots[i]);
const cellOf = (ex, slot) => Math.round(timeOf(ex, slot) * CELLS);
export const isHeld = (ex, line, i) => Boolean(ex.slots[i].tied);
export const givenTies = (ex, voice) => ex.tracks[voice].map((slot) => Boolean(slot.tied));

const heardAt = (notes, cell) => notes.find((r) => r.start <= cell && cell < r.end) ?? null;

// The notes of all voices, with the place in your row of the ones that are yours. What you haven't written is missing.
function sungIn(ex, line) {
  return ex.sung.map((notes, v) => {
    if (!ex.own.includes(v)) return notes;
    const mine = [];
    ex.tracks[v].forEach((slot, k) => {
      const place = ex.starts[v] + k, start = cellOf(ex, slot), end = start + slot.length * CELLS;
      if (slot.tied && line[place] && mine.at(-1)?.end === start) mine.at(-1).end = end;
      else if (line[place]) mine.push({ n: line[place], start, end, place });
    });
    return mine;
  });
}

// The notes that sound together at a place, from the top down. What you haven't written is null.
export function chordAt(ex, line, bar, at = 0) {
  const cell = cellOf(ex, { bar, at });
  return sungIn(ex, line).map((notes) => heardAt(notes, cell)?.n ?? null);
}
// The beat that a place belongs to: { start, chord }.
export const beatOf = (ex, i) => ex.beats.findLast((beat) => beat.start <= cellOf(ex, ex.slots[i]));

// The note that leads to the home note, a half step below it.
const isLeading = (ex, n) => (ex.tonic.midi - n.midi + 120) % 12 === 1 && letterOf(n) === (letterOf(ex.tonic) + 6) % 7;

// --------------------------------------------------------------- one beat

// "chord" is what the figures ask for, "notes" are what sounds: { n, start, end, place }, or null.
function beatMarks(ex, { start, chord }, notes, every = false) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => notes[v]?.place).filter((p) => p !== undefined);
    if (places.length) marks.push({ id, level, bar: places[0], places, voices, ...more });
  };
  const values = { chord };
  for (const v of ex.own) {
    if (!notes[v]) continue;
    const { n } = notes[v], asked = inChord(chord, n);
    if (!asked) add('hForeign', 'mistake', [v], { ...values, n });
    else if (asked.n.alter !== n.alter) add('hSign', 'mistake', [v], { ...values, n, asked: asked.n });
  }
  const mine = notes.flatMap((r, v) => (r?.place !== undefined ? v : []));
  for (const [a, b] of [[0, 1], [1, 2], [2, 3]]) {
    if (!notes[a] || !notes[b]) continue;
    if (notes[a].n.midi < notes[b].n.midi) add('hCrossing', 'weak', [a, b]);
    else if (b < BASS && notes[a].n.step - notes[b].n.step > 7) add('hApart', 'weak', [a, b], { interval: interval(notes[a].n, notes[b].n) });
  }
  const leading = notes.flatMap((r, v) => (r && isLeading(ex, r.n) && inChord(chord, r.n) ? v : []));
  if (leading.length > 1) add('hLeadingTwice', 'weak', leading);
  for (const number of chord.tense) {
    const twice = notes.flatMap((r, v) => (r && tension(chord, r.n) === number ? v : []));
    if (twice.length > 1) add('hTenseTwice', 'mistake', twice, { ...values, n: notes[twice[0]].n, number });
  }
  if (!notes.every(Boolean)) return marks;
  if (!every && marks.some((m) => m.level === 'mistake')) return marks; // first the right notes, then a full chord
  const missing = chord.notes.filter(({ n }) => !notes.some((r) => letterOf(r.n) === letterOf(n)));
  for (const { number, n } of missing) {
    if (number === 3) add('hNoThird', 'mistake', mine, { ...values, n });
    else if (number === 5 && !chord.word.includes('5')) add('hNoFifth', 'weak', mine, { ...values, n });
    else add('hNoFigure', 'mistake', mine, { ...values, n, number });
  }
  return marks;
}

// ----------------------------------------------- from one note to the next

// from, to: the notes that sound before and after this moment. Only voices that both begin a new note can make parallels.
function moveMarks(ex, from, to) {
  const marks = [];
  for (const [a, b] of PAIRS) {
    const four = [from[a], to[a], from[b], to[b]];
    if (!four.every(Boolean) || from[a] === to[a] || from[b] === to[b]) continue;
    const places = [to[a], to[b], from[a], from[b]].map((r) => r.place).filter((p) => p !== undefined);
    if (!places.length || from[a].n.midi === to[a].n.midi || from[b].n.midi === to[b].n.midi) continue;
    const before = interval(from[a].n, from[b].n), after = interval(to[a].n, to[b].n);
    if (after.kind !== 'perfect' || before.kind !== 'perfect' || before.simple !== after.simple) continue;
    const same = Math.sign(to[a].n.midi - from[a].n.midi) === Math.sign(to[b].n.midi - from[b].n.midi);
    const [first, last] = [from[a].place ?? from[b].place, to[a].place ?? to[b].place];
    marks.push({ id: same ? 'hParallel' : 'hTwice', level: same ? 'mistake' : 'weak', bar: last, from: first, places, into: [to[a].place, to[b].place].filter((p) => p !== undefined), voices: [a, b], interval: after });
  }
  for (const v of ex.own) if (from[v] && to[v] && from[v] !== to[v]) marks.push(...leapMarks(v, from[v], to[v]), ...tenseMarks(ex, v, from[v], to[v]));
  return marks;
}

// A dissonance comes from the same note in the chord before, and goes down a step. That holds for the notes on the beats.
// In between a voice may touch one in passing, and the bass has the dissonance only with a 2, where Bach leads it himself.
function tenseMarks(ex, v, from, to) {
  if (v === BASS || from.n.midi === to.n.midi) return [];
  const chordOf = (cell) => ex.beats.findLast(({ start }) => start <= cell), marks = [];
  const add = (id, level, chord, n, number, bar) => bar !== undefined && marks.push({ id, level, bar, from: from.place, places: [from.place, to.place], into: [bar], voices: [v], chord, n, number });
  const { chord: before, start: beat } = chordOf(to.start - 1), { chord: after, start } = chordOf(to.start);
  const leaving = from.start <= beat && tension(before, from.n), coming = start === to.start && tension(after, to.n);
  const steps = to.n.step - from.n.step;
  if (leaving && steps !== -1) add('hResolve' + (HELD.includes(leaving) ? '' : 'Seventh'), HELD.includes(leaving) ? 'mistake' : 'weak', before, from.n, leaving, to.place);
  if (coming && HELD.includes(coming)) add('hPrepare', 'mistake', after, to.n, coming, to.place);
  else if (coming && Math.abs(steps) > 1) add('hPrepareSeventh', 'weak', after, to.n, coming, to.place);
  return marks;
}

function leapMarks(v, from, to) {
  const leap = interval(from.n, to.n), steps = leap.number - 1;
  const mark = (id, level) => [{ id, level, bar: to.place, from: from.place, places: [to.place, from.place], into: [to.place], voices: [v], interval: leap }];
  if (steps === 1 && leap.quality === 'A') return mark('hAugmented', 'mistake');
  if (steps > 7 || steps === 6) return mark('hWideLeap', 'mistake');
  if (steps > 1 && leap.quality === 'A') return mark('hHardLeap', 'weak');
  if (steps > 4) return mark('hBigLeap', 'weak');
  return [];
}

// A note between the beats belongs to the chord, or has a step on one side at least.
function betweenMarks(ex, sung) {
  return ex.own.flatMap((v) => sung[v].flatMap((r, k, notes) => {
    const beat = ex.beats.findLast(({ start }) => start <= r.start);
    if (beat.start === r.start || r.n.midi === notes[k - 1]?.n.midi || fits(beat.chord, r.n)) return [];
    const near = (other) => !other || Math.abs(other.n.step - r.n.step) <= 1;
    return near(notes[k - 1]) || near(notes[k + 1]) ? [] : [{ id: 'hLoose', level: 'mistake', bar: r.place, places: [r.place], voices: [v], chord: beat.chord }];
  }));
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty places are null. With "every" also what follows from another mistake: a
// wrong note can be the reason that the third is missing.
export function check(ex, line, every = false) {
  const sung = sungIn(ex, line);
  const moments = [...new Set(sung.flatMap((notes) => notes.map((r) => r.start)))].sort((a, b) => a - b);
  const at = (cell) => sung.map((notes) => heardAt(notes, cell));
  const marks = ex.beats.flatMap((beat) => {
    const notes = at(beat.start);
    // A note that was held into this beat has been judged already.
    return notes.some((r) => r?.start === beat.start) ? beatMarks(ex, beat, notes, every) : [];
  });
  moments.slice(1).forEach((cell) => marks.push(...moveMarks(ex, at(cell - 1), at(cell))));
  marks.push(...betweenMarks(ex, sung));
  return inOrder(ex, sortMarks(marks, line.every(Boolean)));
}

// Every note that may be offered in this place: the key, and what the figures ask for.
export function candidates(ex, i = 0) {
  const [low, high] = ex.ranges[ex.slots[i].voice].map((name) => note(name).step);
  const { chord } = beatOf(ex, i), list = [];
  for (let step = low; step <= high; step++) {
    const plain = inKey(ex.signature, step), asked = chord.notes.find((c) => letterOf(c.n) === step % 7);
    list.push(plain);
    if (asked && asked.n.alter !== plain.alter) list.push(fromStep(step, asked.n.alter));
  }
  return list.sort((a, b) => a.midi - b.midi);
}
// A black key gets the name that the chord gives it.
export const spelled = (ex, i, n) => candidates(ex, i).find((c) => c.midi === n.midi) ?? n;

const fine = (marks) => !marks.some((m) => m.level === 'mistake');

// The notes that can stand in this place, so that the rest can still be completed without a mistake.
// It tries every pair of notes on every beat, from both ends towards this place.
export function openAt(ex, line, i) {
  const count = ex.tracks[ex.own[0]].length, here = i - ex.starts[ex.slots[i].voice];
  const given = ex.sung.map((notes, v) => (ex.own.includes(v) ? null : notes));
  const options = Array.from({ length: count }, (_, k) => {
    const slot = ex.tracks[ex.own[0]][k], start = cellOf(ex, slot), beat = ex.beats.findLast((b) => b.start <= start);
    let chords = [given.map((notes) => notes && heardAt(notes, start))];
    for (const v of ex.own) {
      const place = ex.starts[v] + k;
      const notes = line[place] ? [line[place]] : candidates(ex, place).filter((n) => fits(beat.chord, n));
      chords = chords.flatMap((chord) => notes.map((n) => chord.map((old, w) => (w === v ? { n, start, place } : old))));
    }
    return chords.filter((chord) => fine(beatMarks(ex, beat, chord)));
  });
  // The given voices can have moved since the last beat.
  const before = (chord, k) => chord.map((r, v) => (given[v] ? heardAt(given[v], cellOf(ex, ex.tracks[ex.own[0]][k]) - 1) : r));
  const goes = (from, to, k) => fine(moveMarks(ex, before(from, k), to));
  for (let k = 1; k <= here; k++) options[k] = options[k].filter((to) => options[k - 1].some((from) => goes(from, to, k)));
  for (let k = count - 2; k >= here; k--) options[k] = options[k].filter((from) => options[k + 1].some((to) => goes(from, to, k + 1)));
  const found = new Map(options[here].map((chord) => chord[ex.slots[i].voice].n).map((n) => [n.name, n]));
  return [...found.values()].sort((a, b) => a.midi - b.midi);
}

// Guided mode: may this note stand here, and if not, why?
export function judge(ex, line, i, n) {
  const { mistakes, weak } = check(ex, line.map((old, k) => (k === i ? n : old)));
  const possible = openAt(ex, line.map((old, k) => (k === i ? null : old)), i).some((o) => o.name === n.name);
  const reasons = possible ? [] : mistakes.filter((m) => m.places.includes(i));
  if (!possible && !reasons.length) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i, places: [i] });
  return { allowed: !reasons.length, reasons, weak: weak.filter((m) => isAbout(m, i)) };
}

// How many notes of your line are the same as in Bach's, beat by beat.
export function sameAsAnswer(ex, line) {
  return ex.slots.filter((slot, i) => line[i] && heardAt(ex.sung[slot.voice], cellOf(ex, slot)).n.name === line[i].name).length;
}
