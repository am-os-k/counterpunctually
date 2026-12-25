// Finds three good voices for every melody in content/exercises/melodies.json, with the melody in each of the four
// voices, where Fux has no exercise for it. It writes content/exercises/quartet-melodies.json:
//
//     node tools/find-quartet.mjs
//
// For every chord it keeps the best ways to get there, bar by bar, and the checker chooses at the end.

import { readFileSync, writeFileSync } from 'node:fs';
import { FOUR, makeExercise, chordKind } from '../js/trio.js';
import { check, barMarks, moveMarks, chordsOf } from '../js/quartet.js';
import { accidental, fromStep, interval, note } from '../js/music.js';

const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
const RANGES = { first: ['C4', 'G5'], second: ['G3', 'C5'], third: ['C3', 'G4'], fourth: ['E2', 'C4'] };
const MIDDLE = { first: 71, second: 65, third: 59, fourth: 51 }; // where a voice feels at home, as a key number
const WAYS = 12; // how many ways to one chord are kept

// The melody in the octave that suits the voice.
function moved(notes, voice) {
  const all = notes.map(note);
  const centre = (Math.min(...all.map((n) => n.midi)) + Math.max(...all.map((n) => n.midi))) / 2;
  const octaves = Math.round((MIDDLE[voice] - centre) / 12);
  return all.map((n) => fromStep(n.step + 7 * octaves, n.alter).name);
}

const fine = (marks) => !marks.some((m) => m.level === 'mistake');
const weight = (marks) => marks.filter((m) => m.level === 'weak').length;

// Lower is better: complete chords with the bass doubled, the upper voices near each other, small moves, and outer
// voices that go different ways.
function chordCost(ex, bar, chord) {
  const inside = bar > 0 && bar < ex.cantus.length - 1, bass = chord[3];
  const above = chord.slice(0, 3).map((n) => interval(bass, n).simple);
  let points = inside ? { triad: 0, sixth: 0.6 }[chordKind(chord)] ?? 5 : chordKind(chord) === 'triad' ? 0 : 1;
  if (![1, 8].some((i) => above.includes(i))) points += 0.8;
  if (interval(chord[1], chord[0]).number > 7) points += 1;
  if (interval(chord[2], chord[1]).number > 7) points += 1;
  if (interval(bass, chord[2]).number > 12) points += 2;
  if (interval(bass, chord[2]).number < 5 && bass.midi < 53) points += 1;
  return points + chord.filter((n) => accidental(ex.signature, n) === -1).length * 1.5 + 3 * weight(barMarks(ex, bar, chord));
}
function moveCost(ex, bar, from, to) {
  const moves = to.map((n, v) => n.step - from[v].step);
  const upperCost = [1, 0, 0.8, 1.8, 3, 4, 5, 5], bassCost = [2, 0, 0.6, 0.5, 0.7, 3, 5, 2];
  let points = ex.own.reduce((sum, v) => sum + (v === 3 ? bassCost : upperCost)[Math.min(7, Math.abs(moves[v]))], 0);
  if (Math.sign(moves[3]) === Math.sign(moves[0]) && moves[0]) points += 1;
  return points + 3 * weight(moveMarks(ex, bar, from, to));
}

function answer(data) {
  const voices = Object.fromEntries(FOUR.map((v) => [v, data.notes]));
  const ex = makeExercise({ ...data, voices, write: FOUR.filter((v) => v !== data.firmus) });
  for (const v of ex.own) ex.ranges[v] = RANGES[FOUR[v]];
  const bars = ex.cantus.length;
  const chords = chordsOf(ex).map((list, bar) => list
    .filter((c) => c.every((n, v) => !v || n.midi < c[v - 1].midi || (n.midi === c[v - 1].midi && [0, bars - 1].includes(bar))))
    .map((chord) => ({ chord, cost: chordCost(ex, bar, chord) })));
  let ends = chords[0].map((c) => [{ list: [c.chord], points: c.cost }]);
  for (let bar = 1; bar < bars; bar++) {
    ends = chords[bar].map((to) => ends.flatMap((ways) => {
      const from = ways[0]?.list.at(-1);
      if (!from || !fine(moveMarks(ex, bar, from, to.chord))) return [];
      const cost = to.cost + moveCost(ex, bar, from, to.chord);
      return ways.map(({ list, points }) => ({ list, points: points + cost }));
    }).sort((a, b) => a.points - b.points).slice(0, WAYS).map(({ list, points }) => ({ list: [...list, to.chord], points })));
  }
  return ends.flat().map(({ list, points }) => {
    const { mistakes, weak } = check(ex, ex.own.flatMap((v) => list.map((chord) => chord[v])));
    return { list, weak, total: points + 3 * weak.length + 100 * mistakes.length, wrong: mistakes.length };
  }).sort((a, b) => a.total - b.total)[0];
}

const have = read('quartet-fux').map((e) => e.of + e.firmus);
const made = [];
for (const { id, by, from, name, final, signature, notes } of read('melodies')) {
  for (const firmus of FOUR) {
    if (have.includes(id + firmus)) continue;
    const best = answer({ final, signature, firmus, notes: moved(notes, firmus) });
    if (!best || best.wrong) throw new Error(`No answer: ${id} ${firmus}`);
    const voices = Object.fromEntries(FOUR.map((v, k) => [v, best.list.map((chord) => chord[k].name)]));
    console.log(id, firmus, best.total.toFixed(1), best.weak.map((m) => m.id).join(' '));
    for (const v of FOUR) console.log('   ', voices[v].join(' '));
    made.push({ id: `quartet-${id}-${firmus}`, of: id, by, from, name, final, signature, firmus, write: FOUR.filter((v) => v !== firmus), voices });
  }
}
writeFileSync(file('quartet-melodies'), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
