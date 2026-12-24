// Finds two good voices for every melody in content/exercises/melodies.json, with the melody above, in the middle and
// below, where Fux has no exercise for it. It writes content/exercises/trio-melodies.json:
//
//     node tools/find-trio.mjs
//
// It works like find-answer.mjs: many answers at once, the most promising ones stay, and the checker chooses at the end.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { VOICES, makeExercise, check, barMarks, moveMarks, candidates, chordKind } from '../js/trio.js';
import { accidental, fromStep, interval, note } from '../js/music.js';

const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
export const RANGES = { upper: ['C4', 'F5'], middle: ['G3', 'C5'], lower: ['E2', 'C4'] };
const MIDDLE = { upper: 69, middle: 62, lower: 53 }; // where a voice feels at home, as a key number
const KEEP = 4000;

// The melody in the octave that suits the voice.
export function moved(notes, voice) {
  const all = notes.map(note);
  const centre = (Math.min(...all.map((n) => n.midi)) + Math.max(...all.map((n) => n.midi))) / 2;
  const octaves = Math.round((MIDDLE[voice] - centre) / 12);
  return all.map((n) => fromStep(n.step + 7 * octaves, n.alter).name);
}

const fine = (marks) => !marks.some((m) => m.level === 'mistake');
const weight = (marks) => marks.filter((m) => m.level === 'weak').length;

// Lower is better: full chords, small moves in the upper voices, and voices that go different ways.
function chordCost(ex, bar, chord) {
  const inside = bar > 0 && bar < ex.cantus.length - 1;
  const [upper, middle, lower] = chord;
  let points = inside ? { triad: 0, sixth: 0.8, thin: 2.5, bare: 6 }[chordKind(chord)] : 0;
  if (bar === 0 && chordKind(chord) !== 'triad') points += 1;
  if (interval(middle, upper).number > 8) points += 2;
  if (interval(lower, middle).number > 12) points += 2;
  if (interval(lower, middle).number < 3) points += 2;
  return points + chord.filter((n) => accidental(ex.signature, n) === -1).length * 1.5 + 3 * weight(barMarks(ex, bar, chord));
}
function moveCost(ex, bar, from, to) {
  const moves = to.map((n, v) => n.step - from[v].step);
  const upperCost = [1.6, 0, 0.8, 1.6, 2.5, 4, 5, 5], bassCost = [2, 0, 0.6, 0.6, 0.8, 3, 5, 2];
  let points = ex.own.reduce((sum, v) => sum + (v === 2 ? bassCost : upperCost)[Math.min(7, Math.abs(moves[v]))], 0);
  if (Math.sign(moves[2]) === Math.sign(moves[0]) && moves[0]) points += 1;
  return points + 3 * weight(moveMarks(ex, bar, from, to));
}

function answer(data) {
  const voices = Object.fromEntries(VOICES.map((v) => [v, data.notes]));
  const write = VOICES.filter((v) => v !== data.firmus);
  const ex = makeExercise({ ...data, voices, write });
  for (const v of ex.own) ex.ranges[v] = RANGES[VOICES[v]];
  const bars = ex.cantus.length;
  const chords = ex.cantus.map((n, bar) => {
    let list = [VOICES.map((v) => (v === data.firmus ? n : null))];
    for (const v of ex.own) list = list.flatMap((chord) => candidates(ex, ex.own.indexOf(v) * bars + bar).map((n) => chord.map((old, k) => (k === v ? n : old))));
    return list.filter((c) => (c[2].midi < c[1].midi || (c[2].midi === c[1].midi && bar === bars - 1)) && c[1].midi <= c[0].midi && fine(barMarks(ex, bar, c)))
      .map((chord) => ({ chord, cost: chordCost(ex, bar, chord), next: new Map() }));
  });
  let lines = chords[0].map((c) => ({ list: [c], points: c.cost }));
  for (let bar = 1; bar < bars; bar++) {
    const step = (from, to) => {
      if (!from.next.has(to)) from.next.set(to, fine(moveMarks(ex, bar, from.chord, to.chord)) ? to.cost + moveCost(ex, bar, from.chord, to.chord) : null);
      return from.next.get(to);
    };
    lines = lines.flatMap(({ list, points }) => chords[bar].flatMap((to) => {
      const cost = step(list.at(-1), to);
      return cost === null ? [] : [{ list, to, points: points + cost }];
    })).sort((a, b) => a.points - b.points).slice(0, KEEP).map(({ list, to, points }) => ({ list: [...list, to], points }));
  }
  return lines.map(({ list, points }) => {
    const line = ex.own.flatMap((v) => list.map(({ chord }) => chord[v]));
    const { mistakes, weak } = check(ex, line);
    return { list: list.map((c) => c.chord), weak, total: points + 3 * weak.length + 100 * mistakes.length, wrong: mistakes.length };
  }).sort((a, b) => a.total - b.total)[0];
}

function writeAll() {
  const have = read('trio-fux').map((e) => e.of + e.firmus);
  const made = [];
  for (const { id, by, from, name, final, signature, notes } of read('melodies')) {
    for (const firmus of VOICES) {
      if (have.includes(id + firmus)) continue;
      const best = answer({ final, signature, firmus, notes: moved(notes, firmus) });
      if (!best || best.wrong) throw new Error(`No answer: ${id} ${firmus}`);
      const voices = Object.fromEntries(VOICES.map((v, k) => [v, best.list.map((chord) => chord[k].name)]));
      console.log(id, firmus, best.total.toFixed(1), best.weak.map((m) => m.id).join(' '));
      for (const v of VOICES) console.log('   ', voices[v].join(' '));
      made.push({ id: `trio-${id}-${firmus}`, of: id, by, from, name, final, signature, firmus, write: VOICES.filter((v) => v !== firmus), voices });
    }
  }
  writeFileSync(file('trio-melodies'), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
}
if (process.argv[1] === fileURLToPath(import.meta.url)) writeAll(); // find-trio2.mjs borrows a part of this
