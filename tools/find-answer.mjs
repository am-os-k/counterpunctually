// Finds a good answer to a cantus firmus that has none in its book.
//
//     node tools/find-answer.mjs above D4 E4 F4 D4 D5 C5 G4 A4 G4 F4 G4 F4 E4 D4
//     node tools/find-answer.mjs melodies
//     node tools/find-answer.mjs melodies 2     (or 3 or 4)
//
// The second one writes content/exercises/species1-melodies.json: a line above and a line below
// every melody in content/exercises/melodies.json that has no exercise yet. The third one does the
// same for second species, with a half rest at the beginning, as Fux likes it, or for third species.
// In fourth species it holds over as many notes as it can.
// It tries many lines at once, always keeps the most promising ones, and lets the checker choose at the end.

import { readFileSync, writeFileSync } from 'node:fs';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import { accidental, fromStep, interval, note } from '../js/music.js';

function answers({ position, cantus, final = cantus.at(-1)[0], signature = 0 }, species = 1) {
  const { makeExercise, check, openNotes, motion } = species >= 2 ? shorter : species1;
  const steps = cantus.map((name) => note(name).step);
  const [low, high] = [Math.min(...steps), Math.max(...steps)];
  const range = position === 'above' ? [low + 2, high + 7] : [low - 7, high - 1];
  const ex = makeExercise({ cantus, answer: cantus, position, final, signature, species, rest: species % 2 === 0, range: range.map((s) => fromStep(s).name) });

  const slots = ex.slots ?? cantus.map((_, bar) => ({ bar, at: 0 }));
  const under = (i) => ex.cantus[slots[i].bar];
  const count = slots.length;

  // Lower is better: small moves, thirds and sixths inside, voices that go different ways.
  function cost(i, from, to) {
    const now = interval(under(i), to);
    const move = Math.abs(to.step - from.step);
    let points = (species >= 2 ? [2, 0, 1.2, 2, 3, 4, 5, 5] : [2, 0, 0.7, 1.2, 2, 3, 4, 4])[Math.min(move, 7)];
    if (now.kind === 'perfect' && !slots[i].at && i < count - 1) points += 1.5;
    if (now.number > 10) points += 4;
    if (species === 4 && !slots[i].at && i < count - 1) points += from.midi === to.midi ? (now.kind === 'dissonant' ? -3 : 0) : 8;
    if (!slots[i].at && motion(under(i - 1), under(i), from, to) !== 'contrary') points += 0.6;
    if (accidental(signature, to) === -1) points += 1;
    if (species === 4 && (position === 'above' ? to.midi < under(i).midi : to.midi > under(i).midi)) points += 3;
    return points;
  }
  const known = new Map();
  const joins = (i, before, n) => { // with the last one or two notes before it
    const last = before.slice(species >= 2 ? -2 : -1);
    const key = [i, ...last.map((m) => m.name), n.name].join();
    if (!known.has(key)) {
      const line = Array(count).fill(null);
      [...last, n].forEach((m, k) => (line[i - last.length + k] = m));
      known.set(key, !check(ex, line).mistakes.length);
    }
    return known.get(key);
  };
  const open = openNotes(ex, Array(count).fill(null));
  let lines = open[0].map((n) => ({ line: [n], points: 0 }));
  for (let i = 1; i < count; i++) {
    lines = lines.flatMap(({ line, points }) => open[i].filter((n) => joins(i, line, n)).map((n) => ({ line: [...line, n], points: points + cost(i, line[i - 1], n) })));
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
  const species = Number(process.argv[3] ?? 1);
  const from = species >= 2 ? [`species${species}-fux`] : ['species1-fux', 'species1-bellermann'];
  const have = from.flatMap(read).map((e) => e.position + e.cantus.join());
  const made = [];
  for (const { id, by, from: source, name, final, signature, notes } of read('melodies')) {
    for (const position of ['above', 'below']) {
      if (have.includes(position + notes.join())) continue;
      const [best] = answers({ position, cantus: notes, final, signature }, species);
      if (!best) throw new Error(`No answer ${position} ${id}`);
      console.log(id, position, best.answer.join(' '), best.weak.join(' '));
      made.push({ id: `${['', 'second-', 'third-', 'fourth-'][species - 1]}${id}-${position}`, ...(species >= 2 && { species }), ...(species % 2 === 0 && { rest: true }), by, from: source, name, final, signature, position, cantus: notes, answer: best.answer });
    }
  }
  writeFileSync(file(`species${species}-melodies`), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
} else {
  const [position, ...cantus] = process.argv.slice(2);
  for (const { answer, weak, total } of answers({ position, cantus }).slice(0, 3)) console.log(total.toFixed(1), JSON.stringify(answer), weak.join(' '));
}
