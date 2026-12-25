// Looks for a good answer in three voices to every melody of the collection, with the melody above, in the
// middle and below, where neither Fux nor Bellermann has one. For third species it writes trio3-melodies.json:
//
//     node tools/find-trio-line.mjs 3
//
// The number is the species. It works like find-trio2.mjs, but goes from note to note and not from bar to bar.
// One of your voices moves, now this one and now the other.

import { readFileSync, writeFileSync } from 'node:fs';
import { accidental, interval } from '../js/music.js';
import { VOICES, makeExercise, chordKind } from '../js/trio.js';
import * as trio3 from '../js/trio3.js';
import * as trio4 from '../js/trio4.js';
import { RANGES, moved } from './find-trio.mjs';

const species = Number(process.argv[2]);
const { rules, search, check } = { 3: trio3, 4: trio4 }[species];
const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
const count = { 3: 4, 4: 2 }[species];
const KEEP = 500;
const counts = { 3: 0, 4: 0.5 }[species]; // when the chord of a bar has to be complete: a held note only makes room for it

const weight = (marks) => marks.reduce((sum, m) => sum + (m.level === 'mistake' ? 100 : { trio3Back: 0.6, trioCrossing: 6, trioAllSame: 1, earlyLeadingNote: 2 }[m.id] ?? 2), 0);
const size = (from, to) => Math.min(7, Math.abs(to.step - from.step));

// How well a chord sounds, and whether the voices lie well.
function chordCost(ex, k, chord) {
  const { bar, at } = ex.tracks[ex.moving][k];
  let points = 3 * weight(rules.noteMarks(ex, k, chord));
  if (!chord.every((n, v, all) => !v || n.midi < all[v - 1].midi || (bar === ex.cantus.length - 1 && n.midi === all[v - 1].midi))) points += 60;
  if (at !== counts && bar < ex.cantus.length - 1) return points;
  if (bar && bar < ex.cantus.length - 1) points += { triad: 0, sixth: 0.5, thin: 1.6, bare: 5 }[chordKind(chord)];
  if (interval(chord[1], chord[0]).number > 8) points += 2;
  if (interval(chord[2], chord[1]).number > 12) points += 2;
  return points + chord.filter((n) => accidental(ex.signature, n) === -1).length * 1.5;
}

function stepCost(ex, k, from, to) {
  const v = ex.moving, { at } = ex.tracks[v][k];
  // In fourth species as many notes as possible are held over.
  const line = species === 4 && at === 0 ? (from[v].midi === to[v].midi ? 0 : 7) : [9, 0, 1, 2.2, 3.2, 4, 7, 4][size(from[v], to[v])];
  let points = 3 * weight(rules.stepMarks(ex, k, from, to)) + line;
  if (at === 0) for (const o of ex.own) if (o !== v) points += (o === 2 ? [2, 0, 0.6, 0.6, 0.8, 3, 5, 2] : [1.6, 0, 0.8, 1.6, 2.5, 4, 5, 5])[size(from[o], to[o])];
  return points;
}

// The line should not turn in a small circle, and not leap twice in a row.
function turnCost(ex, k, notes) {
  const v = ex.moving, [a, b, c] = notes.slice(-3).map((chord) => chord[v]);
  let points = 3 * weight(rules.turnMarks(ex, k, ...notes.slice(-3)));
  if (size(a, b) > 1 && size(b, c) > 1) points += 2.5;
  // Held dissonances are what fourth species is for.
  if (species === 4) return points - (a.midi === b.midi && c.step - b.step === -1 && notes.at(-2).some((n) => interval(n, b).kind === 'dissonant') ? 2 : 0) + (k % 2 && notes.length > 6 && notes.slice(-5, -1).some((chord) => chord[v].midi === c.midi) ? 1.5 : 0);
  const before = notes.slice(-7, -1).map((chord) => chord[v].step);
  points += 0.7 * before.filter((step) => step === c.step).length;
  // The same figure as in the bar before
  const now = notes.slice(-count).map((chord) => chord[v].step), then = notes.slice(-2 * count, -count).map((chord) => chord[v].step);
  if (then.length === count && now.every((step, i) => step === then[i])) points += 6;
  return points;
}

function answer(data) {
  const { firmus, moving, notes } = data, bars = notes.length;
  const voices = Object.fromEntries(VOICES.map((v) => [v, v === moving ? Array(count * (bars - 1)).fill(notes[0]) : notes]));
  const ex = makeExercise({ ...data, voices, write: VOICES.filter((v) => v !== firmus) });
  for (const v of ex.own) ex.ranges[v] = RANGES[VOICES[v]];
  const { after, optionsAt, last } = search(ex, ex.slots.map(() => null));
  let lines = optionsAt(0).map((c) => ({ list: [c], notes: [c.chord], points: chordCost(ex, 0, c.chord) }));
  for (let k = 1; k <= last; k++) {
    const ways = after(k - 1), costs = new Map();
    const next = lines.flatMap(({ list, notes, points }) => (ways.get(list.at(-1)) ?? []).map((c) => {
      if (!costs.has(c)) costs.set(c, chordCost(ex, k, c.chord));
      const chords = [...notes, c.chord];
      return { list, to: c, notes: chords, points: points + costs.get(c) + stepCost(ex, k, notes.at(-1), c.chord) + (k > 1 ? turnCost(ex, k, chords) : 0) };
    }));
    // Of the lines that end with the same chord only the best few go on.
    const kept = new Map();
    lines = next.sort((a, b) => a.points - b.points).filter(({ to }) => kept.set(to, (kept.get(to) ?? 0) + 1).get(to) <= 12).slice(0, KEEP).map(({ list, to, ...rest }) => ({ list: [...list, to], ...rest }));
  }
  const slots = ex.tracks[ex.moving];
  return lines.map(({ notes, points }) => {
    const line = ex.own.flatMap((v) => (v === ex.moving ? notes.map((c) => c[v]) : notes.filter((_, k) => k === 0 || slots[k].at === 0).map((c) => c[v])));
    const { mistakes, weak } = check(ex, line);
    return { ex, line, weak, wrong: mistakes.length, total: points + 3 * weak.length + 100 * mistakes.length };
  }).sort((a, b) => a.total - b.total)[0];
}

const have = [...read(`trio${species}-fux`), ...read(`trio${species}-bellermann`)].map((e) => e.of + e.firmus);
const made = [];
read('melodies').forEach(({ id, by, from, name, final, signature, notes }, i) => VOICES.forEach((firmus, place) => {
  if (have.includes(id + firmus)) return;
  const write = VOICES.filter((v) => v !== firmus), given = moved(notes, firmus);
  const attempt = (moving) => ({ moving, ...answer({ trio: species, final, signature, firmus, moving, notes: given }) });
  let best = attempt(write[(i + place) % 2]);
  if (!best.line || best.wrong) best = attempt(write[(i + place + 1) % 2]); // then the other voice moves
  if (!best.line || best.wrong) throw new Error(`No answer: ${id} ${firmus}`);
  const { moving, ex, line } = best;
  const voices = Object.fromEntries(VOICES.map((v, k) => [v, v === firmus ? given : line.slice(ex.starts[k], ex.starts[k] + ex.tracks[k].length).map((n) => n.name)]));
  console.log(id, firmus, moving, best.total.toFixed(1), best.weak.map((m) => m.id).join(' '));
  for (const v of VOICES) console.log('   ', voices[v].join(' '));
  made.push({ id: `trio${species}-${id}-${firmus}`, of: id, by, from, name, final, signature, firmus, trio: species, moving, write, voices });
}));
writeFileSync(file(`trio${species}-melodies`), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
