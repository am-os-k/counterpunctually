// Figured bass and chorales: four voices over a bass that says with figures which chord belongs to each beat.
//
// An exercise is one line of a chorale by Bach, up to the pause. "voices" has all four as Bach wrote them, each like
// "D5:q | A4:q D5:q. E5:e". The letters are w, h, q, e and s for a whole, half, quarter, eighth and sixteenth note, "." makes
// it half as long again. Bars are only there to read it more easily: "time" is the number of quarters in one, and "upbeat"
// the number of quarters before the first bar line.
// "figures" has a word for each beat: "." for none, or "6", "#", "65" with a sign before the figure it belongs to: "#6".
// After "/" comes a figure in the second half of the beat. It is shown, but it asks nothing of your notes.
// With the figures "none" there are none, and you choose the chords yourself: see readChord.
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

// ------------------------------------------------------- without figures

// The chords that Bach uses in his chorales: the numbers above the bass, and how many half steps they are away from it.
// "root" is the number that has the root. The fifth may be missing where Bach leaves it out.
const CHORDS = [
  { numbers: [3, 5], root: 1, sizes: ['4 7', '3 7', '3 6'] }, { numbers: [3], root: 1, sizes: ['4', '3'] },
  { numbers: [3, 6], root: 6, sizes: ['3 8', '4 9', '3 9'] }, { numbers: [4, 6], root: 4, sizes: ['5 8', '5 9', '6 9'] },
  { numbers: [3, 5, 7], root: 1, sizes: ['4 7 10', '3 7 10', '3 6 9', '3 6 10', '4 7 11'] }, { numbers: [3, 7], root: 1, sizes: ['4 10', '3 10', '4 11', '3 9'] },
  { numbers: [3, 5, 6], root: 6, sizes: ['3 6 8', '4 7 9', '3 7 9', '3 7 8', '3 6 9'] }, { numbers: [3, 4, 6], root: 4, sizes: ['4 6 9', '3 5 8', '3 5 9', '3 6 9'] },
  { numbers: [2, 4, 6], root: 2, sizes: ['2 6 9', '2 5 9', '2 5 8', '1 5 8', '3 6 9'] },
  { numbers: [4, 5], held: 4, sizes: ['5 7'] }, { numbers: [4, 5, 7], held: 4, sizes: ['5 7 10'] },
  { numbers: [2, 3, 5], held: 9, sizes: ['2 4 7', '2 3 7', '1 3 7'] }, { numbers: [2, 3], held: 9, sizes: ['2 4', '2 3'] },
];
const NO_THIRD = ['', '5', '6', '7', '5 7'];
const halfSteps = (from, to) => (((to.midi - from.midi) % 12) + 12) % 12;

// What these notes are together, the bass last: a chord like the one that figures ask for, with its root, or null.
export function readChord(notes) {
  const bass = notes.at(-1), found = new Map([[1, bass]]);
  for (const n of notes) {
    const number = (((n.step - bass.step) % 7) + 7) % 7 + 1;
    if (found.has(number) && found.get(number).alter !== n.alter) return null;
    if (!found.has(number)) found.set(number, n);
  }
  const numbers = [...found.keys()].filter((number) => number > 1).sort();
  const known = CHORDS.find((c) => c.numbers.join() === numbers.join() && c.sizes.includes(numbers.map((number) => halfSteps(bass, found.get(number))).join(' ')));
  const named = numbers.map((number) => ({ number: number === 2 && known?.held === 9 ? 9 : number, n: found.get(number) }));
  if (!known) return NO_THIRD.includes(numbers.join(' ')) ? { bass, notes: [{ number: 1, n: bass }, ...named], tense: [], word: '', bare: true } : null;
  const all = named.map((c) => c.number), root = found.get(known.root ?? 1);
  const third = [...found.values()].find((n) => letterOf(n) === (letterOf(root) + 2) % 7), fifth = [...found.values()].find((n) => letterOf(n) === (letterOf(root) + 4) % 7);
  const kind = known.held ? 'held' : all.includes(7) || all.length === 3 ? 'seventh' : fifth && halfSteps(root, fifth) === 6 ? 'diminished' : halfSteps(root, third) === 4 ? 'major' : 'minor';
  return { bass, word: '', notes: [{ number: 1, n: bass }, ...named], tense: tenseIn(all), root, kind, fourth: numbers.join() === '4,6' };
}
// The notes that you can choose from without figures: the key, the notes that lead to one of its chords, and what the
// given voices have. "major" is the major key with this signature.
const LEADING = [[0, 1], [1, 1], [3, 1], [4, 1], [6, -1]]; // the first, second, fourth and fifth note raised, the seventh lowered
function scaleOf(signature, given) {
  const major = (((signature * 4) % 7) + 7) % 7, list = new Set();
  const add = (n) => list.add(letterOf(n) + ' ' + n.alter);
  for (let k = 0; k < 7; k++) add(inKey(signature, 28 + k));
  for (const [k, by] of LEADING) { const n = inKey(signature, 28 + major + k); add({ step: n.step, alter: n.alter + by }); }
  given.forEach(add);
  return list;
}
const inScale = (ex, n) => ex.scale.has(letterOf(n) + ' ' + n.alter);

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
  const free = data.figures === 'none';
  const words = (free ? Array((end - begin) / QUARTER).fill('.') : data.figures.split(/\s+/)).map((word) => word.split('/'));
  const beats = [];
  words.forEach(([word], i) => {
    const start = begin + i * QUARTER, low = heardAt(sung[BASS], start);
    beats.push({ start, chord: free ? null : word === '.' && i && beats[i - 1].chord.bass.midi === low.n.midi ? beats[i - 1].chord : chordOver(low.n, word, data.signature) });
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
    signature: 0, ...data, free, ...(free && { scale: scaleOf(data.signature ?? 0, sung.flatMap((notes, v) => (own.includes(v) ? [] : notes.map((r) => r.n)))) }), trio: 1, harmony: true, names: FOUR, own, moving: -1, mode, tonic: note(tonic + '4'),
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

// The chord of a beat. Without figures it is the one that the voices make, once all of them are there.
const withChord = (ex, beat, notes) => (ex.free ? { ...beat, chord: notes.every(Boolean) ? readChord(notes.map((r) => r.n)) : null } : beat);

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
  const mine = notes.flatMap((r, v) => (r?.place !== undefined ? v : []));
  for (const v of ex.own) {
    if (!notes[v]) continue;
    const { n } = notes[v];
    if (ex.free) { if (!inScale(ex, n)) add('hOutside', 'mistake', [v], { n }); continue; }
    const asked = inChord(chord, n);
    if (!asked) add('hForeign', 'mistake', [v], { ...values, n });
    else if (asked.n.alter !== n.alter) add('hSign', 'mistake', [v], { ...values, n, asked: asked.n });
  }
  for (const [a, b] of [[0, 1], [1, 2], [2, 3]]) {
    if (!notes[a] || !notes[b]) continue;
    if (notes[a].n.midi < notes[b].n.midi) add('hCrossing', 'weak', [a, b]);
    else if (b < BASS && notes[a].n.step - notes[b].n.step > 7) add('hApart', 'weak', [a, b], { interval: interval(notes[a].n, notes[b].n) });
  }
  const leading = notes.flatMap((r, v) => (r && isLeading(ex, r.n) && (!chord || inChord(chord, r.n)) ? v : []));
  if (leading.length > 1) add('hLeadingTwice', 'weak', leading);
  if (!chord) return notes.every(Boolean) && (every || !marks.some((m) => m.level === 'mistake')) ? [...marks, noChord(notes, mine)] : marks;
  for (const number of chord.tense) {
    const twice = notes.flatMap((r, v) => (r && tension(chord, r.n) === number ? v : []));
    if (twice.length > 1) add('hTenseTwice', 'mistake', twice, { ...values, n: notes[twice[0]].n, number });
  }
  if (!notes.every(Boolean)) return marks;
  if (!every && marks.some((m) => m.level === 'mistake')) return marks; // first the right notes, then a full chord
  if (ex.free) {
    const { n } = chord.root ? { n: null } : chord.notes[0];
    if (chord.bare) add('hNoThird', 'mistake', mine, { n: inKey(ex.signature, n.step + 2) });
    else if (chord.notes.length === 2) add('hNoFifth', 'weak', mine, { n: inKey(ex.signature, chord.bass.step + 4) });
    else if (chord.kind === 'diminished' && chord.root === chord.bass) add('hDiminished', 'weak', mine, { n: chord.bass });
    return marks;
  }
  const missing = chord.notes.filter(({ n }) => !notes.some((r) => letterOf(r.n) === letterOf(n)));
  for (const { number, n } of missing) {
    if (number === 3) add('hNoThird', 'mistake', mine, { ...values, n });
    else if (number === 5 && !chord.word.includes('5')) add('hNoFifth', 'weak', mine, { ...values, n });
    else add('hNoFigure', 'mistake', mine, { ...values, n, number });
  }
  return marks;
}

const noChord = (notes, mine) => {
  const places = mine.map((v) => notes[v].place);
  return { id: 'hNoChord', level: 'mistake', bar: places[0], places, voices: mine, sounds: notes.filter(Boolean).map((r) => r.n).reverse() };
};

// ----------------------------------------------- from one note to the next

// from, to: the notes that sound before and after this moment, and the beats they belong to. Only voices that both begin a
// new note can make parallels.
function moveMarks(ex, from, to, before, after) {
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
  for (const v of ex.own) if (from[v] && to[v] && from[v] !== to[v]) marks.push(...leapMarks(v, from[v], to[v]));
  if (!before.chord || !after.chord) return marks;
  for (const v of ex.free ? [0, 1, 2] : ex.own) if (from[v] && to[v] && from[v] !== to[v]) marks.push(...tenseMarks(ex, v, from, to, before, after));
  return ex.free && before !== after ? [...marks, ...freeMarks(ex, from, to, before, after)] : marks;
}

// A dissonance comes from the same note in the chord before, and goes down a step. That holds for the notes on the beats.
// In between a voice may touch one in passing, and the bass has the dissonance only with a 2, where Bach leads it himself.
// Without figures your own notes can turn a given one into a dissonance. Then the mark is about them.
function tenseMarks(ex, v, from, to, { chord: before, start: beat }, { chord: after, start }) {
  if (v === BASS || from[v].n.midi === to[v].n.midi) return [];
  const marks = [], now = from[v], next = to[v], steps = next.n.step - now.n.step;
  const placesOf = (notes) => (notes[v].place !== undefined ? [notes[v].place] : ex.own.map((w) => notes[w]?.place).filter((p) => p !== undefined));
  const add = (id, level, chord, n, number, at) => {
    const [old] = placesOf(from), [bar] = at === to ? placesOf(to) : [placesOf(to)[0] ?? old];
    if (bar !== undefined) marks.push({ id, level, bar, from: old, places: [...new Set([...placesOf(from), ...placesOf(to)])], into: placesOf(at), voices: [v], chord, n, number });
  };
  const leaving = now.start <= beat && tension(before, now.n), coming = start === next.start && tension(after, next.n);
  if (leaving && steps !== -1) add('hResolve' + (HELD.includes(leaving) ? '' : 'Seventh'), HELD.includes(leaving) ? 'mistake' : 'weak', before, now.n, leaving, now.place === undefined ? from : to);
  if (coming && HELD.includes(coming)) add('hPrepare', 'mistake', after, next.n, coming, to);
  else if (coming && Math.abs(steps) > 1) add('hPrepareSeventh', 'weak', after, next.n, coming, to);
  return marks;
}

// Only where you choose the chords: a note in one voice, and the same one raised or lowered in another voice right after it.
function freeMarks(ex, from, to, before, after) {
  const marks = [];
  for (const [a, b] of PAIRS.flatMap(([x, y]) => [[x, y], [y, x]])) {
    if (letterOf(from[a].n) !== letterOf(to[b].n) || from[a].n.alter === to[b].n.alter || from[a].n.step === to[a].n.step || from[b].n.step === to[b].n.step) continue;
    if (from.some((r, v) => letterOf(r.n) === letterOf(to[b].n) && to[v].n.step === r.n.step)) continue; // one voice makes the step itself
    const places = [to[b], to[a], from[a], from[b]].map((r) => r.place).filter((p) => p !== undefined);
    const bar = to[b].place ?? to[a].place ?? ex.own.map((v) => to[v].place)[0];
    if (places.length && bar !== undefined) marks.push({ id: 'hCross', level: 'weak', bar, from: from[a].place ?? from[b].place ?? bar, places, into: [bar], voices: [a, b].sort(), n: from[a].n, asked: to[b].n });
  }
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
function betweenMarks(ex, sung, beats) {
  return ex.own.flatMap((v) => sung[v].flatMap((r, k, notes) => {
    const beat = beats.findLast(({ start }) => start <= r.start);
    if (!beat.chord || beat.start === r.start || r.n.midi === notes[k - 1]?.n.midi || fits(beat.chord, r.n)) return [];
    const near = (other) => !other || Math.abs(other.n.step - r.n.step) <= 1;
    return near(notes[k - 1]) || near(notes[k + 1]) ? [] : [{ id: 'hLoose', level: 'mistake', bar: r.place, places: [r.place], voices: [v], chord: beat.chord }];
  }));
}

// A chord with 4 and 6 above the bass stands in a close, over a bass that stays, or the bass walks through it.
function fourthMarks(ex, beats, at) {
  return beats.flatMap((beat, k) => {
    if (!beat.chord?.fourth || k && beats[k - 1].chord?.fourth) return [];
    const near = [beats[k - 1], beats[k + 1]].map((other) => other?.chord && other.chord.bass.step - beat.chord.bass.step);
    if (near[1] === undefined && k + 1 < beats.length || near.some((by) => by !== undefined && by % 7 === 0) || near.every((by) => Math.abs(by) === 1)) return [];
    const places = ex.own.map((v) => at(beat.start)[v]?.place).filter((p) => p !== undefined);
    return places.length ? [{ id: 'hSixFour', level: 'weak', bar: places[0], places, voices: ex.own, n: beat.chord.root }] : [];
  });
}

// A line ends on a triad, and not on a note that still has to move.
function lastMarks(ex, { start, chord }, at) {
  if (chord && ['seventh', 'diminished'].includes(chord.kind)) {
    const places = ex.own.map((v) => at(start)[v]?.place).filter((p) => p !== undefined);
    return places.length ? [{ id: 'hLast', level: 'mistake', bar: places[0], places, voices: ex.own, chord }] : [];
  }
  const number = chord?.tense.find((t) => HELD.includes(t)), notes = at(start);
  const v = number ? notes.findIndex((r) => tension(chord, r.n) === number) : -1;
  if (v < 0 || at(ex.end * CELLS - 1)[v] !== notes[v]) return [];
  const places = v in ex.starts ? [notes[v].place] : ex.own.map((w) => notes[w].place);
  return [{ id: 'hResolve', level: 'mistake', bar: places[0], places, voices: [v], chord, n: notes[v].n, number }];
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty places are null. With "every" also what follows from another mistake: a
// wrong note can be the reason that the third is missing.
export function check(ex, line, every = false) {
  const sung = sungIn(ex, line);
  const moments = [...new Set(sung.flatMap((notes) => notes.map((r) => r.start)))].sort((a, b) => a - b);
  const at = (cell) => sung.map((notes) => heardAt(notes, cell));
  const beats = ex.beats.map((beat) => withChord(ex, beat, at(beat.start)));
  const beatAt = (cell) => beats.findLast(({ start }) => start <= cell);
  const marks = beats.flatMap((beat) => {
    const notes = at(beat.start);
    // A note that was held into this beat has been judged already.
    return notes.some((r) => r?.start === beat.start) ? beatMarks(ex, beat, notes, every) : [];
  });
  moments.slice(1).forEach((cell) => marks.push(...moveMarks(ex, at(cell - 1), at(cell), beatAt(cell - 1), beatAt(cell))));
  marks.push(...betweenMarks(ex, sung, beats));
  if (ex.free) marks.push(...fourthMarks(ex, beats, at), ...(ex.part ? [] : lastMarks(ex, beats.at(-1), at))); // "part": these bars are not the end of the line
  return inOrder(ex, sortMarks(marks, line.every(Boolean)));
}

// Every note that may be offered in this place: the key, and what the figures ask for.
export function candidates(ex, i = 0) {
  const [low, high] = ex.ranges[ex.slots[i].voice].map((name) => note(name).step);
  const chord = beatOf(ex, i).chord ?? { notes: [] }, list = [];
  for (let step = low; step <= high; step++) {
    if (ex.free) { for (const alter of [-1, 0, 1]) if (inScale(ex, { step, alter })) list.push(fromStep(step, alter)); continue; }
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
      const notes = line[place] ? [line[place]] : candidates(ex, place).filter((n) => ex.free || fits(beat.chord, n));
      chords = chords.flatMap((chord) => notes.map((n) => chord.map((old, w) => (w === v ? { n, start, place } : old))));
    }
    // A chord with the beat that it stands on.
    return chords.map((notes) => ({ notes, beat: withChord(ex, { ...beat, start }, notes) })).filter((c) => fine(beatMarks(ex, c.beat, c.notes)));
  });
  if (ex.free) {
    const atEnd = (notes) => (cell) => notes.map((r, v) => (given[v] ? heardAt(given[v], cell) : r));
    options[count - 1] = options[count - 1].filter((c) => !lastMarks(ex, c.beat, atEnd(c.notes)).length);
  }
  // The given voices can have moved since the last beat.
  const before = (chord, k) => chord.map((r, v) => (given[v] ? heardAt(given[v], cellOf(ex, ex.tracks[ex.own[0]][k]) - 1) : r));
  const goes = (from, to, k) => fine(moveMarks(ex, before(from.notes, k), to.notes, from.beat, to.beat));
  for (let k = 1; k <= here; k++) options[k] = options[k].filter((to) => options[k - 1].some((from) => goes(from, to, k)));
  for (let k = count - 2; k >= here; k--) options[k] = options[k].filter((from) => options[k + 1].some((to) => goes(from, to, k + 1)));
  const found = new Map(options[here].map((chord) => chord.notes[ex.slots[i].voice].n).map((n) => [n.name, n]));
  return [...found.values()].sort((a, b) => a.midi - b.midi);
}

// Guided mode: may this note stand here, and if not, why?
export function judge(ex, line, i, n) {
  const { mistakes, weak } = check(ex, line.map((old, k) => (k === i ? n : old)));
  const possible = openAt(ex, line.map((old, k) => (k === i ? null : old)), i).some((o) => o.name === n.name);
  const reasons = possible ? [] : mistakes.filter((m) => m.places.includes(i));
  if (!possible && !reasons.length && ex.free && !fillsUp(ex, line, i, n)) {
    const { bar, at } = ex.slots[i], place = (k) => (k === i ? n : line[k]);
    const heard = sungIn(ex, line.map((_, k) => place(k))).map((notes) => heardAt(notes, cellOf(ex, { bar, at })));
    reasons.push(noChord(heard, ex.own.filter((v) => heard[v])));
  }
  if (!possible && !reasons.length) reasons.push({ id: 'deadEnd', level: 'mistake', bar: i, places: [i] });
  return { allowed: !reasons.length, reasons, weak: weak.filter((m) => isAbout(m, i)) };
}

// Is there a chord with this note, when the other voice of yours is still open?
function fillsUp(ex, line, i, n) {
  const { bar, at, voice } = ex.slots[i], other = ex.slots.findIndex((s) => s.voice !== voice && s.bar === bar && s.at === at);
  if (other < 0 || line[other]) return true;
  return candidates(ex, other).some((more) => {
    const chord = readChord(chordAt(ex, line.map((old, k) => (k === i ? n : k === other ? more : old)), bar, at));
    return chord && !chord.bare;
  });
}

// The plain chords that have both the tune and the bass of this place, as { root, kind }.
export function possible(ex, i) {
  const { bar, at } = ex.slots[i], given = chordAt(ex, ex.slots.map(() => null), bar, at).filter(Boolean);
  const list = [];
  for (let step = 28; step < 35; step++) for (const alter of [-1, 0, 1]) for (const [kind, size] of [['major', 4], ['minor', 3]]) {
    const root = fromStep(step, alter);
    const [third, fifth] = [[2, size], [4, 7]].map(([by, half]) => [-1, 0, 1].map((a) => fromStep(step + by, a)).find((n) => n.midi - root.midi === half));
    if (!third || !fifth) continue;
    const chord = [root, third, fifth];
    if (chord.every((n) => inScale(ex, n)) && given.every((n) => chord.some((c) => letterOf(c) === letterOf(n) && c.alter === n.alter))) list.push({ root, kind });
  }
  return list;
}

// How many notes of your line are the same as in Bach's, beat by beat.
export function sameAsAnswer(ex, line) {
  return ex.slots.filter((slot, i) => line[i] && heardAt(ex.sung[slot.voice], cellOf(ex, slot)).n.name === line[i].name).length;
}
