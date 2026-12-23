// Finds a good first-species answer to a cantus firmus that has none in its book.
//
//     node tools/find-answer.mjs above D4 E4 F4 D4 D5 C5 G4 A4 G4 F4 G4 F4 E4 D4
//
// It tries many lines at once, always keeps the most promising ones, and lets the checker choose at the end.

import { makeExercise, check, openNotes, motion } from '../js/species1.js';
import { fromStep, interval, note } from '../js/music.js';

const [position, ...cantus] = process.argv.slice(2);
const steps = cantus.map((name) => note(name).step);
const [low, high] = [Math.min(...steps), Math.max(...steps)];
const range = position === 'above' ? [low + 2, high + 7] : [low - 7, high - 1];
const ex = makeExercise({ cantus, answer: cantus, position, final: cantus[0][0], range: range.map((s) => fromStep(s).name) });

// Lower is better: small moves, thirds and sixths inside, voices that go different ways.
function cost(i, from, to) {
  const now = interval(ex.cantus[i], to);
  const move = Math.abs(to.step - from.step);
  let points = [2, 0, 0.7, 1.2, 2, 3, 4, 4][Math.min(move, 7)];
  if (now.kind === 'perfect' && i < cantus.length - 1) points += 1.5;
  if (now.number > 10) points += 4;
  if (motion(ex.cantus[i - 1], ex.cantus[i], from, to) !== 'contrary') points += 0.6;
  if (to.alter === -1) points += 1;
  return points;
}

const joins = (i, a, b) => {
  const line = Array(cantus.length).fill(null);
  line[i - 1] = a; line[i] = b;
  return !check(ex, line).mistakes.length;
};
const open = openNotes(ex, Array(cantus.length).fill(null));
let lines = open[0].map((n) => ({ line: [n], points: 0 }));
for (let i = 1; i < cantus.length; i++) {
  lines = lines.flatMap(({ line, points }) => open[i].filter((n) => joins(i, line[i - 1], n)).map((n) => ({ line: [...line, n], points: points + cost(i, line[i - 1], n) })));
  lines.sort((a, b) => a.points - b.points);
  lines.length = Math.min(lines.length, 6000);
}
const judged = lines.map(({ line, points }) => {
  const { mistakes, weak } = check(ex, line);
  return { line, weak, total: points + 3 * weak.length + 100 * mistakes.length };
}).sort((a, b) => a.total - b.total);
for (const { line, weak, total } of judged.slice(0, 3)) console.log(total.toFixed(1), JSON.stringify(line.map((n) => n.name)), weak.map((m) => m.id).join(' '));
