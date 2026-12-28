// "Hear it, then name it" for every species after the first. Each question is a bar or two from a line by Fux, Bellermann
// or another old teacher, exactly as they wrote it: nothing is made up, so an answer that they never use is not on offer.

import { note, interval } from './music.js';
import { motion } from './species1.js';
import { slotsOf, isTie } from './shorter.js';
import { slotsFrom, rhythmOf, tiesOf, cellOf } from './rhythm.js';
import { tracksOf, namesOf } from './trio.js';
import { spread, shuffled } from './quiz.js';

// The voices of an exercise with its answer, from high to low: { slots, notes } each. moving: the one with the species, or -1.
export function pieceOf(e) {
  const { signature = 0 } = e;
  if (e.voices) {
    const names = namesOf(e.voices), { tracks, moving } = tracksOf(e);
    return { e, names, signature, moving, species: e.trio ?? 1, voices: names.map((name, v) => ({ slots: tracks[v], notes: e.voices[name].map(note) })) };
  }
  const bars = e.cantus.length, species = e.species ?? 1;
  const slots = species === 5 ? slotsFrom(e.rhythm, e.start) : species === 1 ? e.cantus.map((_, bar) => ({ bar, at: 0, length: 1 })) : slotsOf(bars, e.rest, species === 3 ? 4 : 2);
  const own = { slots, notes: e.answer.map(note) }, given = { slots: e.cantus.map((_, bar) => ({ bar, at: 0, length: 1 })), notes: e.cantus.map(note) };
  const above = e.position === 'above';
  return { e, names: null, signature, moving: above ? 0 : 1, species, voices: above ? [own, given] : [given, own] };
}

// Which notes of the moving voice are held over from the bar before?
function tiesIn({ species, voices, moving }) {
  const { slots, notes } = voices[moving];
  return species === 4 ? notes.map((_, i) => isTie(slots, notes, i)) : species === 5 ? tiesOf(slots, notes) : notes.map(() => false);
}

const soundingAt = ({ slots, notes }, bar, at) => notes[slots.findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at))];
const chordAt = (piece, bar, at = 0) => piece.voices.map((voice) => soundingAt(voice, bar, at));
const lowestOf = (chord) => chord.reduce((low, n) => (n.midi <= low.midi ? n : low));

// The voices that note v of this chord is dissonant with. Between two upper voices only seconds and sevenths count: a fourth
// or tritone there is fine when both agree with the lowest voice.
function clashes(chord, v) {
  const low = lowestOf(chord);
  return chord.filter((n, k) => {
    if (k === v) return false;
    const iv = interval(n, chord[v]);
    return n === low || chord[v] === low ? iv.kind === 'dissonant' : [2, 7].includes(iv.simple);
  });
}

// A few bars by themselves, in the form that js/example.js shows and plays.
export function excerptOf(piece, from, count) {
  const inside = (s) => s.bar >= from && s.bar < from + count;
  const parts = piece.voices.map(({ slots, notes }) => {
    const places = [...slots.keys()].filter((i) => inside(slots[i]));
    const moved = places.map((i) => ({ ...slots[i], bar: slots[i].bar - from }));
    return { places, slots: moved, notes: places.map((i) => notes[i]), rhythm: rhythmOf(moved) };
  });
  const names = (part) => part.notes.map((n) => n.name);
  const { signature, moving } = piece;
  if (moving < 0) return { signature, voices: Object.fromEntries(piece.names.map((name, v) => [name, names(parts[v])])) };
  // In the excerpt the rhythm would hold every repeated note over the bar line. Those that the old teacher plays again are "struck".
  const own = parts[moving], ties = tiesIn(piece), before = piece.names ? parts.slice(0, moving).flatMap((p) => p.notes).length : 0;
  const struck = tiesOf(own.slots, own.notes).flatMap((tie, i) => (tie && !ties[own.places[i]] ? [before + i + 1] : []));
  const line = { signature, rhythm: own.rhythm, start: cellOf(own.slots[0]), struck };
  if (!piece.names) return { ...line, notes: names(own), cantus: names(parts[1 - moving]), below: moving === 1 };
  const divided = Object.fromEntries(piece.names.flatMap((name, v) => (v !== moving && /[^w]/.test(parts[v].rhythm) ? [[name, parts[v].rhythm]] : [])));
  return { ...line, voices: Object.fromEntries(piece.names.map((name, v) => [name, names(parts[v])])), trio: piece.species, moving: piece.names[moving], divided };
}

// ------------------------------------------------------------ what there is to hear

const stepsOf = (notes) => notes.slice(1).map((n, i) => n.step - notes[i].step);
const isCambiata = ([a, b, c, d]) => Math.abs(a) === 1 && b === 2 * a && c === -a && d === -a; // down a step, down a third, up, up

// The notes of the moving voice in one bar, and those of the next.
const inBar = (piece, bar) => {
  const { slots, notes } = piece.voices[piece.moving];
  return [...slots.keys()].filter((i) => slots[i].bar === bar).map((i) => ({ i, n: notes[i], ...slots[i] }));
};
const clash = (piece, { bar, at }) => clashes(chordAt(piece, bar, at), piece.moving);

// The note that is held into this bar, with what follows it.
function heldInto(piece, bar) {
  const [here, next] = inBar(piece, bar);
  if (!here || here.at || !tiesIn(piece)[here.i] || !next) return null;
  return { here, next, with: clash(piece, here) };
}

// Each kind of question: how many bars you hear, the answers, and what is true of the bars from here on (null: nothing to ask).
export const KINDS = {
  // Second species
  second: { bars: 2, answers: ['consonant', 'passing'], find(piece, bar) {
    const notes = inBar(piece, bar);
    return notes.length === 2 && inBar(piece, bar + 1).length === 2 ? { answer: clash(piece, notes[1]).length ? 'passing' : 'consonant', at: [notes[1]] } : null;
  } },
  passing: { bars: 2, answers: ['noteNone', 'note2', 'note4', 'noteBoth'], find(piece, bar) {
    const notes = [bar, bar + 1].map((b) => inBar(piece, b));
    if (notes.some((n) => n.length !== 2)) return null;
    const [a, b] = notes.map((n) => clash(piece, n[1]).length > 0);
    return { answer: a && b ? 'noteBoth' : a ? 'note2' : b ? 'note4' : 'noteNone', at: notes.map((n) => n[1]).filter((_, k) => [a, b][k]) };
  } },
  // Third species
  count: { bars: 2, answers: ['0', '1', '2'], find(piece, bar) {
    const notes = inBar(piece, bar);
    if (notes.length !== 4) return null;
    const rough = notes.filter((n) => clash(piece, n).length);
    return { answer: String(rough.length), at: rough };
  } },
  figure: { bars: 2, answers: ['run', 'turn', 'cambiata', 'leap'], find(piece, bar) {
    const notes = inBar(piece, bar), next = inBar(piece, bar + 1)[0];
    if (notes.length !== 4 || !next) return null;
    const steps = stepsOf([...notes.map((s) => s.n), next.n]), inside = steps.slice(0, 3);
    // The same shape upside down, or without the dissonance, is not Fux's cambiata, but it sounds much like it: no fair question.
    if (isCambiata(steps)) return steps[0] < 0 && clash(piece, notes[1]).length ? { answer: 'cambiata', at: [notes[1]] } : null;
    if (inside.some((s) => Math.abs(s) !== 1)) return { answer: 'leap' };
    return { answer: new Set(inside).size === 1 ? 'run' : 'turn' };
  } },
  // Fourth species
  held: { bars: 2, answers: ['consonant', 'dissonant'], find(piece, bar) {
    const held = heldInto(piece, bar + 1);
    return held && { answer: held.with.length ? 'dissonant' : 'consonant', at: [held.here] };
  } },
  suspension: { bars: 2, answers: ['7-6', '4-3', '9-8', '2-3', 'bass'], find(piece, bar) {
    const held = heldInto(piece, bar + 1);
    if (!held?.with.length || held.here.n.step - held.next.n.step !== 1) return null;
    const chord = chordAt(piece, bar + 1), low = lowestOf(chord), after = lowestOf(chordAt(piece, bar + 1, held.next.at));
    const { simple } = interval(held.with[0], held.here.n);
    if (held.here.n === low) return chord.length > 2 ? { answer: 'bass', at: [held.here] } : simple === 2 ? { answer: '2-3', at: [held.here] } : null;
    if (!held.with.includes(low) || after.midi !== low.midi) return null;
    const answer = { 7: '7-6', 4: '4-3', 2: '9-8' }[interval(low, held.here.n).simple];
    return answer ? { answer, at: [held.here] } : null;
  } },
  // Fifth species
  rhythm: { bars: 1, answers: ['hh', 'qqqq', 'hqq', 'qqh', 'e'], find(piece, bar) {
    const own = inBar(piece, bar), rhythm = rhythmOf(own);
    return own[0]?.at ? null : { answer: rhythm.includes('e') ? 'e' : rhythm };
  } },
  release: { bars: 2, answers: ['plain', 'early', 'decorated'], find(piece, bar) {
    const held = heldInto(piece, bar + 1);
    if (!held?.with.length) return null;
    const { here, next } = held, down = here.n.step - next.n.step === 1;
    if (!inBar(piece, bar + 1).some((s) => s.at >= 0.25 && here.n.step - s.n.step === 1)) return null; // it never arrives
    return { answer: down && next.at === 0.5 ? 'plain' : down && next.at === 0.25 ? 'early' : 'decorated', at: [here] };
  } },
  // First species in three and four voices
  chord: { bars: 1, answers: ['triad', 'sixth', 'noFifth', 'bareSixth', 'hollow'], find(piece, bar) {
    const chord = chordAt(piece, bar);
    if (!chord.every(Boolean)) return null; // one comes in after a rest
    const low = lowestOf(chord), has = new Set(chord.map((n) => interval(low, n).simple));
    if (!has.has(3)) return { answer: has.has(6) ? 'bareSixth' : 'hollow' };
    return { answer: has.has(5) ? 'triad' : has.has(6) ? 'sixth' : 'noFifth' };
  } },
  outer: { bars: 2, answers: ['contrary', 'oblique', 'similar', 'parallel'], find(piece, bar) {
    const chords = [bar, bar + 1].map((b) => chordAt(piece, b)), low = chords.map((c) => c.at(-1)), high = chords.map((c) => c[0]);
    if (chords.some((c) => c.some((n) => n.midi > c[0].midi || n.midi < c.at(-1).midi))) return null; // crossed voices
    return low[0].midi === low[1].midi && high[0].midi === high[1].midi ? null : { answer: motion(low[0], low[1], high[0], high[1]) };
  } },
};

// The notes that a question is about, each with the one that it is dissonant with, or else the lowest of the others.
export const pairsOf = ({ piece, at = [] }) => at.map((s) => {
  const chord = chordAt(piece, s.bar, s.at), others = chord.filter((_, v) => v !== piece.moving);
  const rough = clashes(chord, piece.moving), low = lowestOf(rough.length ? rough : others);
  return [s.n, low].sort((a, b) => a.step - b.step);
});

// Everything the old answers have for this kind of question: [{ piece, bar, answer, at }].
export function findAll(kind, exercises) {
  const { bars, find } = KINDS[kind];
  return exercises.map(pieceOf).flatMap((piece) => {
    const last = Math.max(...piece.voices.map((v) => v.slots.at(-1).bar));
    return Array.from({ length: last + 2 - bars }, (_, bar) => ({ piece, bar, ...(find(piece, bar) ?? {}) })).filter((q) => q.answer);
  });
}

// data: { quiz, count, answers }. Returns [{ piece, bar, answer, at, excerpt }], each answer about equally often and in any order.
export function makeHeard({ quiz: kind, count, answers = KINDS[kind].answers }, exercises, random = Math.random) {
  const all = findAll(kind, exercises), used = new Set();
  return spread(answers, count, random).map((wanted) => {
    const fitting = shuffled(all.filter((q) => q.answer === wanted), random).map((q) => ({ ...q, excerpt: excerptOf(q.piece, q.bar, KINDS[kind].bars) }));
    // The same bars can stand in more than one exercise.
    const nameOf = ({ excerpt }) => JSON.stringify([excerpt.notes, excerpt.cantus, excerpt.voices]);
    const q = fitting.find((q) => !used.has(nameOf(q))) ?? fitting[0];
    used.add(nameOf(q));
    return q;
  });
}
