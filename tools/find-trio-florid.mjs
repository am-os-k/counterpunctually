// Looks for a good answer in fifth species for three voices to every melody of the collection, with the melody above, in the
// middle and below, where Fux has none. It writes trio5-melodies.json:
//
//     node tools/find-trio-florid.mjs
//
// The voice in whole notes comes from an answer in one of the species before. Against those two voices it builds a line
// in mixed lengths, note by note, and always keeps the best lines for each moment, as find-answer.mjs does in two voices.

import { readFileSync, writeFileSync } from 'node:fs';
import { accidental } from '../js/music.js';
import { VOICES, makeExercise, chordAt, chordKind } from '../js/trio.js';
import { CELLS } from '../js/rhythm.js';
import { waysOn, barLineIn } from '../js/florid.js';
import { rules, check, candidates, isSuspended } from '../js/trio5.js';
import { RANGES } from './find-trio.mjs';

const file = (name) => new URL(`../content/exercises/${name}.json`, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
const KEEP = 300;
const LETTER = { 8: 'w', 6: 'd', 4: 'h', 2: 'q', 1: 'e' };

// The rhythm of a line, one string for each bar. "~" is a note that is held over.
function rhythmOf(notes, count) {
  const bars = Array.from({ length: count }, () => []);
  for (const { start, end } of notes) {
    const line = (Math.floor(start / CELLS) + 1) * CELLS;
    bars[Math.floor(start / CELLS)].push(LETTER[Math.min(end, line) - start]);
    if (end > line) bars[line / CELLS].push('~' + LETTER[end - line]);
  }
  return bars.map((bar) => bar.join(''));
}

const weight = (marks) => marks.reduce((sum, m) => sum + (m.level === 'mistake' ? 1000 : { trioCrossing: 8, trioHiddenBass: 0, trioTwice: 0 }[m.id] ?? 3), 0);

function answer(data) {
  const bars = data.voices[data.firmus].length, end = (bars - 1) * CELLS;
  const ex = makeExercise({ ...data, rhythm: 'h' + 'w'.repeat(bars - 1), voices: { ...data.voices, [data.moving]: data.voices[data.moving].slice(0, bars) } });
  const v = ex.moving;
  ex.ranges[v] = RANGES[data.moving];
  const whole = ex.voices.map((notes, k) => (k === v ? null : notes));
  const all = candidates(ex, ex.starts[v] + 1), last = candidates(ex, ex.starts[v] + bars - 1);
  const chord = (cell, n) => whole.map((notes, k) => (k === v ? n : notes[Math.floor(cell / CELLS)]));

  // What the last note adds. "grown" is a note that was only held a little longer.
  function cost(notes, grown = false) {
    const r = notes.at(-1), p = notes.at(-2), long = r.end - r.start;
    let points = weight(rules.noteLevel(ex, { notes, whole }, notes.length - 1));
    if (r.start < CELLS && notes.length === 1) points += weight(rules.barLevel(ex, whole, 0, null, r));
    const line = r.start % CELLS === 0 ? r.start : barLineIn(r);
    if (line) points += weight(rules.barLevel(ex, whole, line / CELLS, line === r.start ? p : r, r));
    if (r.end === end) points += weight(rules.closeLevel(ex, whole, r));
    if (points >= 900) return points;
    if (long > 4) points -= isSuspended(ex, Math.floor(line / CELLS), chord(line, r.n)) ? 3.5 : 2;
    if (long === 1) points += 1.2;
    if (accidental(ex.signature, r.n) === -1) points += 1;
    if (grown || !p) return points;
    points += [3, 0, 0.8, 1.2, 2, 3, 4, 4][Math.min(7, Math.abs(r.n.step - p.n.step))];
    const turns = notes.slice(-6);
    if (turns.length === 6 && turns.every((t, i) => i < 3 || t.n.midi === turns[i - 3].n.midi)) points += 5;
    if (notes.slice(-5).filter((t) => t.n.midi === r.n.midi).length > 2) points += 3;
    if (r.start % (CELLS / 2) === 0 && r.start < end) points += { triad: 0, sixth: 0, thin: 0.8, bare: 3 }[chordKind(chord(r.start, r.n))];
    return points;
  }

  const waiting = new Map(), done = [];
  const keep = (line) => {
    if (line.points > 900) return;
    const at = line.notes.at(-1).end;
    waiting.set(at, [...(waiting.get(at) ?? []), line]);
  };
  for (const n of all) keep({ notes: [{ n, start: CELLS / 2, end: CELLS }], points: cost([{ n, start: CELLS / 2, end: CELLS }]) });
  for (let now = CELLS; now <= end; now++) {
    const lines = (waiting.get(now) ?? []).sort((a, b) => a.points - b.points).slice(0, KEEP);
    waiting.delete(now);
    const next = [];
    for (const { notes, points } of lines) {
      let dull = 0; // a rhythm that was just there
      if (now % CELLS === 0) {
        const past = rhythmOf(notes, bars).slice(0, now / CELLS), bar = past.at(-1);
        dull = 2.5 * past.slice(-4, -1).filter((b) => b === bar).length + (bar === 'hh' ? 1 : 0) + (bar.includes('e') && past.filter((b) => b.includes('e')).length > 2 ? 4 : 0);
      }
      for (const { held, length } of waysOn(ex, notes, true)) {
        if (held) { next.push({ notes: held, points: points + dull + cost(held, true) }); continue; }
        for (const n of now === end ? last : all) {
          const before = notes.at(-1);
          if (n.midi === before.n.midi && before.start % 4 !== 2) continue;
          const line = [...notes, { n, start: now, end: now + length }];
          next.push({ notes: line, points: points + dull + cost(line) });
        }
      }
    }
    if (now === end) done.push(...next.filter((l) => l.points < 900));
    else next.forEach(keep);
  }
  return done.sort((a, b) => a.points - b.points).slice(0, 200).map(({ notes, points }) => {
    const rhythm = rhythmOf(notes, bars).map((b) => b.replace(/~/g, '')).join(' ');
    const line = notes.flatMap(({ n, start, end: stop }) => (stop > (Math.floor(start / CELLS) + 1) * CELLS ? [n.name, n.name] : [n.name]));
    const made = { rhythm, voices: { ...data.voices, [data.moving]: line } };
    const ready = makeExercise({ ...data, ...made });
    const { mistakes, weak } = check(ready, ready.answer);
    return { ...made, wrong: mistakes.length, weak, total: points + 3 * weak.length + 100 * mistakes.length + bare(ready) };
  }).sort((a, b) => a.total - b.total)[0];
}
const bare = (ex) => ex.cantus.filter((_, bar) => bar && bar < ex.cantus.length - 1 && ![0, 0.25, 0.5].some((at) => ['triad', 'sixth'].includes(chordKind(chordAt(ex, ex.answer, bar, at))))).length;

const have = read('trio5-fux').map((e) => e.of + e.firmus);
const before = ['trio-melodies', 'trio-fux', 'trio4-melodies', 'trio4-fux', 'trio4-bellermann', 'trio3-melodies', 'trio3-fux', 'trio3-bellermann', 'trio2-melodies', 'trio2-fux'].flatMap(read);
const made = [];
read('melodies').forEach(({ id, by, from, name, final, signature }, i) => VOICES.forEach((firmus, place) => {
  if (have.includes(id + firmus)) return;
  const write = VOICES.filter((v) => v !== firmus), wanted = write[(i + place) % 2];
  // The two voices in whole notes, from every answer that has them. The voice whose turn it is comes first.
  const attempts = before.filter((e) => e.of === id && e.firmus === firmus).flatMap((e) => write.filter((v) => v !== e.moving).map((still) => ({ e, still, moving: write.find((v) => v !== still) })));
  let best = null;
  for (const turn of [true, false]) {
    for (const { e, still, moving } of attempts.filter((a) => (a.moving === wanted) === turn)) {
      const voices = Object.fromEntries(VOICES.map((v) => [v, v === moving ? e.voices[firmus] : e.voices[v]]));
      const found = answer({ trio: 5, final, signature: signature ?? 0, firmus, moving, write, voices });
      if (found && !found.wrong && (!best || found.total < best.total)) best = { ...found, moving, still };
    }
    if (best?.total < 0) break; // otherwise the other voice may do better
  }
  if (!best) throw new Error(`No answer: ${id} ${firmus}`);
  console.log(id, firmus, best.moving, best.total.toFixed(1), best.rhythm, best.weak.map((m) => m.id).join(' '));
  for (const v of VOICES) console.log('   ', best.voices[v].join(' '));
  made.push({ id: `trio5-${id}-${firmus}`, of: id, by, from, name, final, signature, firmus, trio: 5, moving: best.moving, rhythm: best.rhythm, write, voices: best.voices });
}));
writeFileSync(file('trio5-melodies'), '[\n' + made.map((e) => '  ' + JSON.stringify(e)).join(',\n') + '\n]\n');
