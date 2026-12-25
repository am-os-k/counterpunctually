// The rules of first species in four voices: a cantus firmus and three more lines, note against note.
// What it shares with three voices is in trio.js: the exercise itself, your notes in one row, and the marks.
//
// The fourth voice only doubles a note of the chord. So now a chord should be complete, and with more voices there is
// less room to move: Fux keeps the rules of motion "as far as possible" (p. 114). What he does himself in his eleven
// answers (pp. 115-121) is never more here than a remark.
// The words that explain each id are in content/en/quartet.json.

import { interval, accidental } from './music.js';
import { leapMark, sortMarks } from './melody.js';
import { motion, raises, isRaisedLeadingNote } from './species1.js';
import { placeOf, chordAt, chordKind, bassOf, lastBar, isHome, isRaisedThird, mayRaise, voiceMarks, inOrder, candidates, fine, judgeWith, main, crossMarks } from './trio.js';

export { candidates, voiceMarks as lineMarks };

const BASS = 3;
const PAIRS = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];

const isRaised = (ex, n) => isRaisedLeadingNote(ex, n) || isRaisedThird(ex, n);

// ---------------------------------------------------------------- one bar

export function barMarks(ex, bar, chord, at = 0) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => placeOf(ex, v, bar, at)).filter((p) => p >= 0);
    if (places.length) marks.push({ id, level, bar: main(ex, places), places, voices, ...more });
  };
  const last = lastBar(ex), inside = bar > 0 && bar < last;
  const bass = bassOf(chord), low = chord.lastIndexOf(bass);

  chord.forEach((n, v) => {
    if (!n) return;
    const flatB = !ex.signature && n.alter === -1 && n.step % 7 === 6;
    if (accidental(ex.signature, n) && !isRaisedLeadingNote(ex, n) && !flatB && !(mayRaise(ex, bar) && isRaisedThird(ex, n))) add(raises(ex) ? 'foreignNote' : 'foreignNoteNoSharp', 'mistake', [v]);
    if (bar !== last - 1 && isRaisedLeadingNote(ex, n)) add('earlyLeadingNote', 'weak', [v]);
  });

  if (bass) {
    if (!inside && !isHome(ex, bass)) add(bar ? 'quartetEnd' : 'quartetStart', 'mistake', [low]);
    chord.forEach((n, v) => {
      if (!n || v === low) return;
      const iv = interval(bass, n), more = { interval: iv };
      if (iv.kind === 'dissonant') return add(iv.simple === 4 && iv.quality === 'P' ? 'quartetFourth' : 'quartetDissonance', 'mistake', [v, low], more);
      if (!inside && iv.simple === 6) add(bar ? 'quartetEnd' : 'quartetStart', 'mistake', [v, low], more);
      if (bar === last && iv.simple === 3 && iv.quality === 'm') add('quartetMinorEnd', 'mistake', [v], more);
    });
  }
  for (const [a, b] of PAIRS) {
    if (!chord[a] || !chord[b]) continue;
    const iv = interval(chord[a], chord[b]);
    // The notes over the bass may form a fourth or a tritone, but not a second or seventh.
    if (iv.kind === 'dissonant' && ![4, 5].includes(iv.simple) && (!bass || (a !== low && b !== low))) add('quartetClash', 'mistake', [a, b], { interval: iv });
    if (chord[a].midi < chord[b].midi) add('quartetCrossing', 'weak', [a, b]);
    else if (iv.number === 1 && inside) add('quartetUnison', 'weak', [a, b]);
    if (b === a + 1 && b < BASS && iv.number > 8 && chord[a].midi > chord[b].midi) add('quartetApart', 'weak', [a, b], { interval: iv });
    if ([a, b].every((v) => isRaised(ex, chord[v])) && chord[a].step % 7 === chord[b].step % 7) add('quartetRaisedTwice', 'mistake', [a, b]);
  }
  if (!chord.every(Boolean)) return marks;

  // The close: one voice steps down to the home note, another steps up to it.
  if (bar === last - 1) {
    const { home } = ex;
    const fromBelow = chord.some((n) => n.step % 7 === (home.step + 6) % 7 && (!raises(ex) || isRaisedLeadingNote(ex, n)));
    const fromAbove = chord.some((n) => n.step % 7 === (home.step + 1) % 7);
    if (!fromBelow || !fromAbove) add('quartetClose', 'mistake', ex.own);
  }
  // Every chord of Fux's has a third, except some at the end. Once in a hundred bars the fifth is missing.
  const kind = chordKind(chord);
  if (inside && kind === 'bare') add('quartetNoThird', 'mistake', ex.own);
  if (inside && kind === 'thin') add('quartetThin', 'weak', ex.own);
  return marks;
}

// ------------------------------------------- from one bar to the next

// Two voices that go the same way into a fifth or octave. Then "both" says how: 'parallel', 'hidden' (a mistake),
// 'excused' or 'fine'. With the bass, Fux only does it when the bass makes the leap, and the other voice moves a third at most.
function pairMove(b, fromA, toA, fromB, toB) {
  const after = interval(toA, toB);
  if (after.kind !== 'perfect') return null;
  const before = interval(fromA, fromB);
  const same = before.kind === 'perfect' && before.simple === after.simple;
  const how = motion(fromA, toA, fromB, toB);
  if (how === 'contrary' && same) return { how: 'twice', after };
  if (how !== 'similar' && how !== 'parallel') return null;
  if (same) return { how: 'parallel', after };
  const a = Math.abs(toA.step - fromA.step), low = Math.abs(toB.step - fromB.step);
  if (b === BASS && !((low >= 3 && a <= 2) || a === 7)) return { how: 'hidden', after };
  return { how: a === 1 || (b < BASS && low === 1) ? 'step' : 'leaps', after };
}

function voiceMoves(ex, from, to) {
  const marks = [];
  const leap = leapMark(from, to);
  const id = { sixthDown: 'quartetSixthDown', chromaticStep: 'quartetChromatic' }[leap?.id];
  if (leap) marks.push({ id: id ?? leap.id, level: id ? 'weak' : leap.level, interval: leap.interval });
  if (isRaisedLeadingNote(ex, from) && to.midi !== from.midi + 1) marks.push({ id: 'leadingNoteUp', level: 'mistake' });
  if (accidental(ex.signature, from) === -1 && to.midi > from.midi) marks.push({ id: 'flatDown', level: 'weak' });
  return marks;
}

// The marks belong to the bar you arrive in.
export function moveMarks(ex, bar, from, to) {
  const marks = [];
  const add = (id, level, voices, more = {}) => {
    const places = voices.map((v) => placeOf(ex, v, bar)).filter((p) => p >= 0);
    if (places.length) marks.push({ id, level, bar: main(ex, places), from: main(ex, places) - 1, places: places.flatMap((p) => [p, p - 1]), voices, ...more });
  };
  const there = (v) => from[v] && to[v];
  for (const [a, b] of PAIRS) {
    const move = there(a) && there(b) && pairMove(b, from[a], to[a], from[b], to[b]);
    if (!move) continue;
    const more = { interval: move.after };
    if (move.how === 'parallel') add('quartetParallel', 'mistake', [a, b], more);
    // Against shorter notes Fux writes it seven times in sixteen answers, for want of a better way (pp. 125-128, 131).
    else if (move.how === 'hidden') ex.trio > 1 ? add('quartetHiddenNeed', 'weak', [a, b], more) : add('quartetHidden', 'mistake', [a, b], more);
    else if (move.how === 'twice') add('quartetTwice', 'weak', [a, b], more);
    // The outer voices are heard best. In the others it only stands out when neither voice moves by step.
    else if (bar === lastBar(ex)) continue;
    else if (b < BASS && move.how === 'leaps') add('quartetHiddenUpper', 'weak', [a, b], more);
    else if (b === BASS && (a === 0 || move.how === 'leaps')) add('quartetHiddenExcused', 'weak', [a, b], more);
  }
  const ways = to.map((_, v) => (there(v) ? Math.sign(to[v].midi - from[v].midi) : 0));
  if (ways[0] && ways.every((w) => w === ways[0])) add('quartetAllSame', 'weak', ex.own);
  for (const v of ex.own) if (there(v)) voiceMoves(ex, from[v], to[v]).forEach(({ id, level, ...more }) => add(id, level, [v], more));
  return [...marks, ...crossMarks(ex, bar, from, to, 'quartetCrossRelation', 'weak')];
}

// --------------------------------------------------- the lines as a whole

// Low thirds sound dim (Fux p. 116). Now and then one can't be avoided, but a row of them can.
function darkMarks(ex, chords) {
  const dark = chords.map((c) => c[2].midi > c[3].midi && interval(c[2], c[3]).number === 3 && c[3].midi < 53);
  const start = dark.findIndex((_, bar) => dark.slice(bar, bar + 3).length === 3 && dark.slice(bar, bar + 3).every(Boolean));
  if (start < 0) return [];
  const places = [0, 1, 2].flatMap((k) => [2, 3].map((v) => placeOf(ex, v, start + k)).filter((p) => p >= 0));
  return [{ id: 'quartetDark', level: 'weak', bar: places[0], places, voices: [2, 3] }];
}

// ------------------------------------------------------------ public parts

// All marks for the notes written so far. Empty places are null.
export function check(ex, line) {
  const chords = ex.cantus.map((_, bar) => chordAt(ex, line, bar));
  const marks = chords.flatMap((chord, bar) => [...barMarks(ex, bar, chord), ...(bar ? moveMarks(ex, bar, chords[bar - 1], chord) : [])]);
  const full = line.every(Boolean);
  if (full) marks.push(...darkMarks(ex, chords));
  if (!ex.part) marks.push(...voiceMarks(ex, line));
  return inOrder(ex, sortMarks(marks, full));
}

// Every chord that can stand in each bar. With three voices to write there are thousands to try, so this is done once.
const allChords = new WeakMap();
export function chordsOf(ex) {
  if (!allChords.has(ex)) allChords.set(ex, ex.cantus.map((_, bar) => {
    let chords = [ex.voices.map((notes, v) => (ex.own.includes(v) ? null : notes[bar]))];
    for (const v of ex.own) {
      const notes = candidates(ex, placeOf(ex, v, bar));
      chords = chords.flatMap((chord) => notes.map((n) => chord.map((old, k) => (k === v ? n : old))));
      // While notes are missing, only leave out what clashes with every bass there could be.
      chords = chords.filter((chord) => PAIRS.every(([a, b]) => !chord[a] || !chord[b] || ![2, 7].includes(interval(chord[a], chord[b]).simple)));
    }
    return chords.filter((chord) => fine(barMarks(ex, bar, chord)));
  }));
  return allChords.get(ex);
}

// Can these two chords follow each other? A mistake is always between two voices, or in one of them.
const known = new WeakMap();
function follows(ex, bar, from, to) {
  if (!known.has(ex)) known.set(ex, new Map());
  const seen = known.get(ex);
  const ask = (key, answer) => {
    if (!seen.has(key)) seen.set(key, answer());
    return seen.get(key);
  };
  const code = (n) => n.step * 3 + n.alter + 1;
  const own = (v) => ex.own.includes(v);
  for (const v of ex.own) if (!ask(((v + 8) * 256 + code(from[v])) * 256 + code(to[v]), () => fine(voiceMoves(ex, from[v], to[v])))) return false;
  for (const [a, b] of PAIRS) {
    if (!own(a) && !own(b)) continue;
    const key = ((((b === BASS ? 1 : 0) * 256 + code(from[a])) * 256 + code(to[a])) * 256 + code(from[b])) * 256 + code(to[b]);
    if (!ask('p' + key, () => !['parallel', 'hidden'].includes(pairMove(b, from[a], to[a], from[b], to[b])?.how))) return false;
  }
  return true;
}

// The notes that can stand in this place, so that the rest can still be completed without a mistake.
export function openAt(ex, line, i) {
  const bars = ex.cantus.length, here = ex.slots[i].bar;
  const options = chordsOf(ex).map((chords, bar) => {
    const written = ex.own.map((v) => [v, line[placeOf(ex, v, bar)]]).filter(([, n]) => n);
    return chords.filter((chord) => written.every(([v, n]) => chord[v].name === n.name));
  });
  for (let bar = 1; bar <= here; bar++) options[bar] = options[bar].filter((to) => options[bar - 1].some((from) => follows(ex, bar, from, to)));
  for (let bar = bars - 2; bar >= here; bar--) options[bar] = options[bar].filter((from) => options[bar + 1].some((to) => follows(ex, bar + 1, from, to)));
  const { voice } = ex.slots[i];
  const found = new Map(options[here].map((chord) => [chord[voice].name, chord[voice]]));
  return [...found.values()].sort((a, b) => a.midi - b.midi);
}

// Guided mode: may this note stand here, and if not, why?
export const judge = (ex, line, i, n) => judgeWith({ check, openAt }, ex, line, i, n);
