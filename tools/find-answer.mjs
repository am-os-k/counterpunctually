// Finds a good answer to a cantus firmus that has none in its book.
//
//     node tools/find-answer.mjs above D4 E4 F4 D4 D5 C5 G4 A4 G4 F4 G4 F4 E4 D4
//     node tools/find-answer.mjs melodies
//     node tools/find-answer.mjs melodies 2     (or 3, 4 or 5)
//
// The second one writes content/exercises/species1-melodies.json: a line above and a line below
// every melody in content/exercises/melodies.json that has no exercise yet. The third one does the
// same for second species, with a half rest at the beginning, as Fux likes it, or for third species.
// In fourth species it holds over as many notes as it can, and in fifth species it mixes the lengths.
// It tries many lines at once, always keeps the most promising ones, and lets the checker choose at the end.

import { readFileSync, writeFileSync } from 'node:fs';
import * as species1 from '../js/species1.js';
import * as shorter from '../js/shorter.js';
import * as florid from '../js/florid.js';
import { CELLS } from '../js/rhythm.js';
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

// Fifth species: note by note through the bars, keeping the best lines for each moment.
function floridAnswers({ position, cantus, final = cantus.at(-1)[0], signature = 0 }) {
  const steps = cantus.map((name) => note(name).step);
  const range = (position === 'above' ? [Math.min(...steps) + 2, Math.max(...steps) + 7] : [Math.min(...steps) - 7, Math.max(...steps) - 1]).map((s) => fromStep(s).name);
  const ex = florid.makeExercise({ cantus, answer: cantus, rhythm: 'w', position, final, signature, species: 5, range });
  const all = florid.candidates(ex), end = (cantus.length - 1) * CELLS;
  const letter = { 8: 'w', 6: 'd', 4: 'h', 2: 'q', 1: 'e' };
  // The rhythm of a line, one string for each bar. "~" is a note that is held over.
  const rhythmOf = (notes) => {
    const bars = cantus.map(() => []);
    for (const { start, end: stop } of notes) {
      const line = (Math.floor(start / CELLS) + 1) * CELLS;
      bars[Math.floor(start / CELLS)].push(letter[Math.min(stop, line) - start]);
      if (stop > line) bars[line / CELLS].push('~' + letter[stop - line]);
    }
    return bars.map((b) => b.join(''));
  };
  const cost = (notes) => {
    const r = notes.at(-1), p = notes.at(-2);
    let points = r.end - r.start > 4 ? -2 : r.end - r.start === 1 ? 1.2 : 0;
    if (p) points += [r.n.midi === p.n.midi ? 3 : 0, 0, 0.8, 1.2, 2, 3, 4, 4][Math.min(7, Math.abs(r.n.step - p.n.step))];
    points += florid.marksAt(ex, notes, notes.length - 1).reduce((sum, m) => sum + (m.level === 'mistake' ? 1000 : 4), 0);
    if (r.start % CELLS === 0 && interval(ex.cantus[Math.floor(r.start / CELLS)], r.n).kind === 'perfect') points += 1;
    if (accidental(signature, r.n) === -1) points += 1;
    const turns = notes.slice(-6);
    if (turns.length === 6 && turns.every((t, i) => i < 3 || t.n.midi === turns[i - 3].n.midi)) points += 5;
    if (notes.length > 4 && notes.slice(-5).filter((t) => t.n.midi === r.n.midi).length > 2) points += 3;
    return points;
  };
  let waiting = new Map([[CELLS, all.map((n) => ({ notes: [{ n, start: CELLS / 2, end: CELLS }], points: cost([{ n, start: CELLS / 2, end: CELLS }]) }))]]);
  let done = [];
  for (let now = CELLS; now <= end; now++) {
    const lines = (waiting.get(now) ?? []).filter((l) => l.points < 900).sort((a, b) => a.points - b.points).slice(0, 700);
    waiting.delete(now);
    const keep = (line) => waiting.set(line.notes.at(-1).end, [...(waiting.get(line.notes.at(-1).end) ?? []), line]);
    for (const { notes, points } of lines) {
      if (now % CELLS === 0) { // a full bar: a rhythm that was just there is dull
        const bars = rhythmOf(notes).slice(0, now / CELLS), last = bars.at(-1);
        const dull = 2.5 * bars.slice(-4, -1).filter((b) => b === last).length + (last === 'hh' ? 1 : 0) + (bars.filter((b) => b.includes('e')).length > 2 && last.includes('e') ? 4 : 0);
        for (const way of florid.waysOn(ex, notes, true)) goOn(way, notes, points + dull);
      } else for (const way of florid.waysOn(ex, notes, true)) goOn(way, notes, points);
    }
    function goOn({ held, length }, notes, points) {
      const last = notes.at(-1);
      if (held) return keep({ notes: held, points: points + cost(held) - 1 });
      for (const n of all) {
        if (n.midi === last.n.midi && last.start % 4 !== 2) continue;
        const next = [...notes, { n, start: now, end: now + length }];
        const line = { notes: next, points: points + cost(next) };
        if (now === end) done.push(line);
        else if (line.points < 900) keep(line);
      }
    }
  }
  return done.filter((l) => l.points < 900).sort((a, b) => a.points - b.points).slice(0, 300).map(({ notes, points }) => {
    const rhythm = rhythmOf(notes).map((b) => b.replace(/~/g, ''));
    const pieces = notes.flatMap(({ n, start, end: stop }) => (stop > (Math.floor(start / CELLS) + 1) * CELLS ? [n.name, n.name] : [n.name]));
    const made = florid.makeExercise({ ...ex, cantus, answer: pieces, rhythm: rhythm.join(' ') });
    const { mistakes, weak } = florid.check(made, made.answer);
    return { answer: pieces, rhythm: rhythm.join(' '), weak: weak.map((m) => m.id), total: points + 3 * weak.length + 100 * mistakes.length };
  }).sort((a, b) => a.total - b.total);
}

if (process.argv[2] === 'melodies') {
  const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
  const read = (name) => JSON.parse(readFileSync(file(name)));
  const species = Number(process.argv[3] ?? 1);
  const from = species >= 2 ? [`species${species}-fux`] : ['species1-fux', 'species1-bellermann'];
  const have = [...from.flatMap(read), ...read('masters').filter((e) => e.species === species)].map((e) => e.position + e.cantus.join());
  const made = [];
  for (const { id, by, from: source, name, final, signature, notes } of read('melodies')) {
    for (const position of ['above', 'below']) {
      if (have.includes(position + notes.join())) continue;
      const [best] = species === 5 ? floridAnswers({ position, cantus: notes, final, signature }) : answers({ position, cantus: notes, final, signature }, species);
      if (!best) throw new Error(`No answer ${position} ${id}`);
      console.log(id, position, best.answer.join(' '), best.rhythm ?? '', best.weak.join(' '));
      made.push({ id: `${['', 'second-', 'third-', 'fourth-', 'fifth-'][species - 1]}${id}-${position}`, ...(species >= 2 && { species }), ...(species % 2 === 0 && { rest: true }), by, from: source, name, final, signature, position, cantus: notes, answer: best.answer, ...(best.rhythm && { rhythm: best.rhythm }) });
    }
  }
  writeFileSync(file(`species${species}-melodies`), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
} else {
  const [position, ...cantus] = process.argv.slice(2);
  for (const { answer, weak, total } of answers({ position, cantus }).slice(0, 3)) console.log(total.toFixed(1), JSON.stringify(answer), weak.join(' '));
}
