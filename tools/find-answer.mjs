// Finds a good first-species answer to a cantus firmus that has none in its book.
//
//     node tools/find-answer.mjs above D4 E4 F4 D4 D5 C5 G4 A4 G4 F4 G4 F4 E4 D4
//     node tools/find-answer.mjs melodies
//
// The second one writes content/exercises/species1-melodies.json: a line above and a line below
// every melody in content/exercises/melodies.json that has no exercise yet.
// It tries many lines at once, always keeps the most promising ones, and lets the checker choose at the end.

import { readFileSync, writeFileSync } from 'node:fs';
import { makeExercise, check, openNotes, motion } from '../js/species1.js';
import { accidental, fromStep, interval, note } from '../js/music.js';

function answers({ position, cantus, final = cantus.at(-1)[0], signature = 0 }) {
  const steps = cantus.map((name) => note(name).step);
  const [low, high] = [Math.min(...steps), Math.max(...steps)];
  const range = position === 'above' ? [low + 2, high + 7] : [low - 7, high - 1];
  const ex = makeExercise({ cantus, answer: cantus, position, final, signature, range: range.map((s) => fromStep(s).name) });

  // Lower is better: small moves, thirds and sixths inside, voices that go different ways.
  function cost(i, from, to) {
    const now = interval(ex.cantus[i], to);
    const move = Math.abs(to.step - from.step);
    let points = [2, 0, 0.7, 1.2, 2, 3, 4, 4][Math.min(move, 7)];
    if (now.kind === 'perfect' && i < cantus.length - 1) points += 1.5;
    if (now.number > 10) points += 4;
    if (motion(ex.cantus[i - 1], ex.cantus[i], from, to) !== 'contrary') points += 0.6;
    if (accidental(signature, to) === -1) points += 1;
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
  return lines.map(({ line, points }) => {
    const { mistakes, weak } = check(ex, line);
    return { answer: line.map((n) => n.name), mistakes, weak: weak.map((m) => m.id), total: points + 3 * weak.length + 100 * mistakes.length };
  }).sort((a, b) => a.total - b.total);
}

if (process.argv[2] === 'melodies') {
  const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
  const read = (name) => JSON.parse(readFileSync(file(name)));
  const have = [...read('species1-fux'), ...read('species1-bellermann')].map((e) => e.cantus.join());
  const made = [];
  for (const { id, by, from, name, final, signature, notes } of read('melodies')) {
    if (have.includes(notes.join())) continue;
    for (const position of ['above', 'below']) {
      const [best] = answers({ position, cantus: notes, final, signature });
      if (!best) throw new Error(`No answer ${position} ${id}`);
      console.log(id, position, best.answer.join(' '), best.weak.join(' '));
      made.push({ id: `${id}-${position}`, by, from, name, final, signature, position, cantus: notes, answer: best.answer });
    }
  }
  writeFileSync(file('species1-melodies'), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
} else {
  const [position, ...cantus] = process.argv.slice(2);
  for (const { answer, weak, total } of answers({ position, cantus }).slice(0, 3)) console.log(total.toFixed(1), JSON.stringify(answer), weak.join(' '));
}
