// Second species in three voices for every melody in content/exercises/melodies.json, with the melody above, in the
// middle and below, where Fux has no exercise for it. It writes content/exercises/trio2-melodies.json:
//
//     node tools/find-trio2.mjs
//
// It works like find-trio.mjs. The half notes are now in one of your voices, now in the other.

import { readFileSync, writeFileSync } from 'node:fs';
import { VOICES, makeExercise, moveMarks, chordKind } from '../js/trio.js';
import { check, choicesOf, insideMarks, intoMarks, isHeldHere, isPassing } from '../js/trio2.js';
import { accidental, interval } from '../js/music.js';
import { RANGES, moved } from './find-trio.mjs';

const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
const KEEP = 1500;

const fine = (marks) => !marks.some((m) => m.level === 'mistake');
const weight = (marks) => marks.filter((m) => m.level === 'weak').length;
const remember = (map, key, work) => { if (!map.has(key)) map.set(key, work()); return map.get(key); };

// Lower is better: full chords on the strong half, or at least by the second one.
function barCost(ex, bar, { strong, weak }) {
  const [upper, middle, lower] = weak, inside = bar > 0 && bar < ex.cantus.length - 1;
  const kinds = { triad: 0, sixth: 0.6, thin: 2, bare: 4.5 };
  let points = 0;
  if (inside && strong.every(Boolean)) {
    points += kinds[chordKind(strong)];
    if (!['triad', 'sixth'].includes(chordKind(strong)) && ['triad', 'sixth'].includes(chordKind(weak))) points -= 1;
  }
  if (interval(middle, upper).number > 8) points += 2;
  if (interval(lower, middle).number > 12) points += 2;
  points += weak.filter((n) => accidental(ex.signature, n) === -1).length * 1.5;
  const h = ex.moving;
  if (bar < ex.cantus.length - 1 && strong[h]) {
    points += [0, 0, 0.7, 1.6, 2.5, 4, 5, 3][Math.min(7, Math.abs(weak[h].step - strong[h].step))];
    if (isPassing(ex, bar, weak)) points -= 1; // that is what this species is about
  }
  return points;
}
function moveCost(ex, from, to) {
  return ex.own.reduce((sum, v) => {
    const size = Math.min(7, Math.abs(to[v].step - from[v].step));
    return sum + (v === ex.moving ? [1, 0, 1, 2, 3, 5, 6, 5] : v === 2 ? [2, 0, 0.6, 0.6, 0.8, 3, 5, 2] : [1.6, 0, 0.8, 1.6, 2.5, 4, 5, 5])[size];
  }, 0);
}

function answer(data) {
  const { firmus, halves, notes } = data, bars = notes.length;
  const voices = Object.fromEntries(VOICES.map((v) => [v, v === halves ? Array(2 * bars - 2).fill(notes[0]) : notes]));
  const ex = makeExercise({ ...data, voices, write: VOICES.filter((v) => v !== firmus) });
  for (const v of ex.own) ex.ranges[v] = RANGES[VOICES[v]];
  const inOrder = (c, last) => c.filter(Boolean).every((n, v, all) => !v || n.midi < all[v - 1].midi || (last && n.midi === all[v - 1].midi));
  const choices = choicesOf(ex).map((list, bar) => list.filter(({ strong, weak }) => inOrder(strong, bar === bars - 1) && inOrder(weak, bar === bars - 1))
    .map((c) => ({ ...c, cost: barCost(ex, bar, c) + 4 * weight(insideMarks(ex, bar, c.strong, c.weak, !c.free)) })));
  let lines = choices[0].map((c) => ({ list: [c], points: c.cost }));
  for (let bar = 1; bar < bars; bar++) {
    const firsts = Map.groupBy(choices[bar], (c) => c.strong), moves = new Map(), entries = [...firsts];
    lines = lines.flatMap(({ list, points }) => {
      const from = list.at(-1);
      return entries.flatMap(([strong, next]) => {
        const move = remember(remember(moves, from.weak, () => new Map()), strong, () => {
          const marks = moveMarks(ex, bar, from.weak, strong);
          return fine(marks) ? moveCost(ex, from.weak, strong) + 3 * weight(marks) : null;
        });
        if (move === null) return [];
        const held = isHeldHere(ex, bar, from.weak, strong);
        const into = intoMarks(ex, bar, from, strong);
        if (!fine(into)) return [];
        // The line in halves should not circle around one note.
        const again = strong[ex.moving].midi === from.strong[ex.moving]?.midi ? 1.5 : 0;
        return next.filter((c) => (held ? c.held : c.free)).map((c) => ({ list, to: c, points: points + move + again + c.cost }));
      }).sort((a, b) => a.points - b.points).slice(0, 40);
    }).sort((a, b) => a.points - b.points).slice(0, KEEP).map(({ list, to, points }) => ({ list: [...list, to], points }));
  }
  return lines.map(({ list, points }) => {
    const line = ex.own.flatMap((v) => list.flatMap(({ strong, weak }, bar) => (v !== ex.moving || bar === bars - 1 ? [strong[v]] : bar ? [strong[v], weak[v]] : [weak[v]])));
    const { mistakes, weak } = check(ex, line);
    return { ex, line, weak, wrong: mistakes.length, total: points + 3 * weak.length + 100 * mistakes.length };
  }).sort((a, b) => a.total - b.total)[0];
}

const have = read('trio2-fux').map((e) => e.of + e.firmus);
const made = [];
read('melodies').forEach(({ id, by, from, name, final, signature, notes }, k) => VOICES.forEach((firmus, place) => {
  if (have.includes(id + firmus)) return;
  const write = VOICES.filter((v) => v !== firmus), given = moved(notes, firmus);
  const attempt = (halves) => ({ halves, ...answer({ final, signature, firmus, halves, notes: given }) });
  let best = attempt(write[(k + place) % 2]);
  if (!best.line || best.wrong) best = attempt(write[(k + place + 1) % 2]); // then the other voice moves
  const { halves } = best;
  if (!best.line || best.wrong) throw new Error(`No answer: ${id} ${firmus}`);
  const voices = Object.fromEntries(VOICES.map((v, i) => [v, v === firmus ? given : best.line.slice(best.ex.starts[i], best.ex.starts[i] + best.ex.tracks[i].length).map((n) => n.name)]));
  console.log(id, firmus, halves, best.total.toFixed(1), best.weak.map((m) => m.id).join(' '));
  for (const v of VOICES) console.log('   ', voices[v].join(' '));
  made.push({ id: `trio2-${id}-${firmus}`, of: id, by, from, name, final, signature, firmus, halves, write, voices });
}));
writeFileSync(file('trio2-melodies'), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
