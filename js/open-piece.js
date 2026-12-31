// An imitation, a canon or a short fugue of your own: every voice is yours from the first note to the last.
//
// Before you begin you choose the mode, the voice that begins and when the next one follows. That makes an exercise for imitation.js
// with "open" and voices that hold nothing yet. What the first voice sings alone is what the others take up, so what there is to
// copy, and in a fugue the theme and its answer, follow from the notes as they are now: see asWritten.
//
// The answer of a fugue isn't made for you either. In all the themes with answers by Fux and Bellermann in this course (35 of them) the theme
// begins on the first or the fifth note of the mode and the answer on the other one. Each note of the answer is a fifth or a fourth away from
// the one in the theme, tones and semitones stay, and if it changes from the fifth to the fourth or back, then within the first three notes.

import { note, fromStep, inKey } from './music.js';
import { CELLS, cellOf } from './rhythm.js';

const NAMES = { 2: ['upper', 'lower'], 3: ['upper', 'middle', 'lower'], 4: ['first', 'second', 'third', 'fourth'] };
// The middle of each voice, on the staff. Each may go a sixth up and down from there.
const MIDDLE = { upper: 'A4', middle: 'D4', lower: 'E3', first: 'B4', second: 'F4', third: 'B3', fourth: 'E3' };
const TWO = { upper: 'A4', lower: 'C4' }; // two voices by themselves stay close together
// Who follows whom: the next voice up or down.
const ORDER = {
  upper: ['upper', 'middle', 'lower'], middle: ['middle', 'upper', 'lower'], lower: ['lower', 'middle', 'upper'],
  first: ['first', 'second', 'third', 'fourth'], second: ['second', 'first', 'fourth', 'third'], third: ['third', 'fourth', 'first', 'second'], fourth: ['fourth', 'third', 'second', 'first'],
};

// The kinds: how many voices, and what there is to choose. "after" is in eighth notes.
export const OPEN = {
  imitation: { voices: 2, after: [4, 8, 12, 16], bars: [6, 14] },
  canon: { voices: 2, after: [4, 8, 12, 16], bars: [6, 14], at: true },
  fugue2: { voices: 2, after: [16, 24, 32], fugue: true },
  fugue3: { voices: 3, after: [16, 24, 32], fugue: true },
  fugue4: { voices: 4, after: [16, 24, 32], fugue: true },
};
export const voicesOf = (kind) => NAMES[OPEN[kind].voices];
// In a fugue the length follows from the theme: every voice sings it once, and then comes the close.
export const barsFor = (kind, after) => (OPEN[kind].voices * after) / CELLS + 3;

const nameAt = (step) => 'CDEFGAB'[step % 7] + Math.floor(step / 7);
const nearest = (letter, step) => { const low = 'CDEFGAB'.indexOf(letter); return low + 7 * Math.round((step - low) / 7); };

// The exercise. at: how many steps the copy in a canon lies above the first voice, or below it.
export function openPiece({ kind, final, bars, lead, after, at = 0 }) {
  const { voices: count, fugue, at: exact } = OPEN[kind], names = NAMES[count];
  const order = count > 2 ? ORDER[lead] : [lead, names.find((name) => name !== lead)];
  const middle = Object.fromEntries(names.map((name) => [name, note((count > 2 ? MIDDLE : TWO)[name]).step]));
  if (exact) { // both voices around the same middle, as far apart as the copy is
    const centre = note('F4').step;
    middle[order[0]] = centre - Math.trunc(at / 2);
    middle[order[1]] = middle[order[0]] + at;
  }
  const begins = Object.fromEntries(order.map((name, k) => [name, k * after]));
  // Nothing but a note to hold the place in each bar. Your line begins empty.
  const empty = (name) => {
    const home = name === order[1] && exact ? nearest(final, middle[order[0]]) + at : nearest(final, middle[name]), n = nameAt(home), from = begins[name];
    return Array.from({ length: bars }, (_, bar) => (from >= (bar + 1) * CELLS ? 'r:w' : from > bar * CELLS ? `r:h ${n}:h` : `${n}:w`)).join(' | ');
  };
  return {
    imitation: true, open: true, kind, final, leads: lead, voices: Object.fromEntries(names.map((name) => [name, empty(name)])),
    ranges: Object.fromEntries(names.map((name, voice) => [voice, [nameAt(middle[name] - 6), nameAt(middle[name] + 6)]])),
    ...(exact && { canon: { free: bars - 1 } }),
    ...(fugue && { fugue: { enters: begins, round: 1, last: true, open: true } }),
  };
}

// ------------------------------------------------------- what the others take up

const letterOf = (n) => n.name.slice(0, -1);

// The exercise with what the first voice sings alone, as far as it is there.
export function asWritten(ex, sung) {
  if (!ex.open) return ex;
  const alone = sung[ex.lead].filter((r) => r.start < ex.entry), notes = alone.filter((r) => r.n);
  const unknown = !notes.length || alone.at(-1).end < ex.entry || alone.some((r, k) => k && alone[k - 1].end < r.start);
  const need = unknown ? 0 : notes.length;
  const now = { ...ex, unknown, need, aim: Math.max(4, need) };
  if (!ex.plan) return now;
  const second = ex.plan.begins.indexOf(ex.entry);
  const theme = unknown ? [] : notes.map((r) => ({ n: r.n, start: r.start - notes[0].start, end: r.end - notes[0].start }));
  const edges = [ex.final, nameAt(note(ex.final + '4').step + 4)[0]];
  const { form, late } = unknown ? { form: [] } : answerTo(ex, theme, edges, sung[second].filter((r) => r.n && r.start >= ex.entry));
  return { ...now, plan: { ...ex.plan, forms: [theme, form], need: unknown ? Infinity : need, unknown, edges, second, late } };
}

const mod = (x) => ((x % 7) + 7) % 7;
// The answer as you sing it, and where you don't yet, or where it can't be right, as the theme goes on. late: where it changes too late.
export function answerTo(ex, theme, edges, own) {
  const form = [];
  let late;
  theme.forEach(({ n, start, end }, k) => {
    const mine = own[k]?.n, before = form[k - 1]?.n, model = theme[k - 1]?.n;
    const apart = k ? before.step - model.step : undefined;
    let right;
    if (!k) {
      const wanted = [edges[1], edges[0]][edges.indexOf(letterOf(n))]; // the other one
      right = mine && (wanted ? letterOf(mine) === wanted : [3, 4].includes(mod(mine.step - n.step))) ? mine : wanted ? inKey(ex.signature ?? 0, nearest(wanted, n.step)) : inKey(ex.signature ?? 0, n.step + 4);
    } else {
      const same = sameTones(ex, before, n.midi - model.midi, n.step + apart);
      const there = mine && mine.step - n.step, turns = mine && there !== apart && Math.abs(there - apart) === 1 && [3, 4].includes(mod(there));
      right = turns ? mine : same;
      if (turns && k > 2) late ??= own[k].start;
    }
    form.push({ n: right, start, end });
  });
  return { form, late };
}
// The note on this step that keeps the tones and semitones of the theme.
const sameTones = (ex, before, distance, step) => [0, 1, -1].map((alter) => fromStep(step, alter)).find((n) => n.midi - before.midi === distance) ?? inKey(ex.signature ?? 0, step);

// ------------------------------------------------------- the order in which you write

// First what the first voice sings alone, then the copy or the theme in each voice that follows, and then one voice after the other.
export function placesInOrder(ex, sung, empty) {
  const long = ex.entry - ex.begins[ex.lead], order = ex.begins.map((cell, voice) => [cell, voice]).sort((a, b) => a[0] - b[0]).map(([, voice]) => voice);
  const rank = (i) => {
    const { voice, ...slot } = ex.slots[i], theme = cellOf(slot) < ex.begins[voice] + long;
    return order.indexOf(voice) + (theme && !ex.canon ? 0 : order.length);
  };
  return [...empty].sort((a, b) => rank(a) - rank(b) || a - b);
}
