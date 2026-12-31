// An imitation, a canon or a short fugue of your own: every voice is yours from the first note to the last.
//
// The staves are empty, and nothing is known but the mode. The voice that sings first leads, and another one comes in where you write its
// first note. Up to there it rests. What the first voice sings alone is what the others take up. So what there is to copy, and in a fugue the
// theme and its answer, follow from the notes as they are now: see asWritten. How the piece grows is in free-voices.js.
//
// Only of a canon you say more before you begin: who leads, and when and where the copy follows. After that it follows by itself.
//
// The answer of a fugue isn't made for you either. In all the themes with answers by Fux and Bellermann in this course (35 of them) the theme
// begins on the first or the fifth note of the mode and the answer on the other one. Each note of the answer is a fifth or a fourth away from
// the one in the theme, tones and semitones stay, and if it changes from the fifth to the fourth or back, then within the first three notes.

import { note, fromStep, inKey } from './music.js';
import { CELLS } from './rhythm.js';

const NAMES = { 2: ['upper', 'lower'], 3: ['upper', 'middle', 'lower'], 4: ['first', 'second', 'third', 'fourth'] };
// The middle of each voice, on the staff. Each may go a sixth up and down from there.
const MIDDLE = { upper: 'A4', middle: 'D4', lower: 'E3', first: 'B4', second: 'F4', third: 'B3', fourth: 'E3' };
const TWO = { upper: 'A4', lower: 'C4' }; // two voices by themselves stay close together

// The kinds, with how many voices they have. "after" is in eighth notes.
export const OPEN = {
  imitation: { voices: 2 },
  canon: { voices: 2, after: [4, 8, 12, 16], at: true },
  fugue2: { voices: 2, fugue: true },
  fugue3: { voices: 3, fugue: true },
  fugue4: { voices: 4, fugue: true },
};
export const namesOf = (kind) => NAMES[OPEN[kind].voices];

const nameAt = (step) => 'CDEFGAB'[step % 7] + Math.floor(step / 7);
const nearest = (letter, step) => { const low = 'CDEFGAB'.indexOf(letter); return low + 7 * Math.round((step - low) / 7); };

// The exercise. ended: these are all the bars. Only for a canon: lead is the voice that begins, and at says how many steps the copy lies
// above it, or below it.
export function openPiece({ kind, final, bars, lead, after, at = 0, ended = false, ...about }) {
  const { voices: count, fugue, at: exact } = OPEN[kind], names = NAMES[count];
  const middle = Object.fromEntries(names.map((name) => [name, note((count > 2 ? MIDDLE : TWO)[name]).step]));
  const follow = names.find((name) => name !== lead);
  if (exact) { // both voices around the same middle, as far apart as the copy is
    middle[lead] = note('F4').step - Math.trunc(at / 2);
    middle[follow] = middle[lead] + at;
  }
  // Nothing but a note to hold the place in each bar. Your line begins empty.
  const empty = (name) => {
    const home = exact && name === follow ? nearest(final, middle[lead]) + at : nearest(final, middle[name]), n = nameAt(home), from = exact && name === follow ? after : 0;
    return Array.from({ length: bars }, (_, bar) => (from >= (bar + 1) * CELLS ? 'r:w' : from > bar * CELLS ? `r:h ${n}:h` : `${n}:w`)).join(' | ');
  };
  return {
    ...about, imitation: true, open: true, ended, kind, final, voices: Object.fromEntries(names.map((name) => [name, empty(name)])),
    ranges: Object.fromEntries(names.map((name, voice) => [voice, [nameAt(middle[name] - 6), nameAt(middle[name] + 6)]])),
    ...(exact && { leads: lead, after, at, canon: ended ? { free: bars - 1 } : {} }), // before the end the copy stops, so that both can close
    ...(fugue && { fugue: { enters: Object.fromEntries(names.map((name) => [name, 0])), round: 1, last: true, open: true } }),
  };
}

// ------------------------------------------------------- what the others take up

const letterOf = (n) => n.name.slice(0, -1);

// The exercise with what the notes say: who leads, where the others come in, and what the first voice sings alone, as far as it is there.
export function asWritten(open, sung) {
  if (!open.open) return open;
  const begins = open.canon ? open.begins : sung.map((notes) => notes.find((r) => r.n)?.start), first = Math.min(...begins.filter((cell) => cell !== undefined));
  const lead = open.canon ? open.lead : Math.max(0, begins.indexOf(first)), entry = Math.min(...begins.filter((cell, v) => v !== lead && cell !== undefined)); // Infinity while it is alone
  const ex = { ...open, begins, lead, entry };
  const alone = sung[lead].filter((r) => r.start < entry && r.end > first), notes = alone.filter((r) => r.n);
  const unknown = entry === Infinity || !notes.length || alone.at(-1).end < entry || alone.some((r, k) => k && alone[k - 1].end < r.start);
  const need = unknown ? 0 : notes.length;
  const now = { ...ex, unknown, need, aim: Math.max(4, need) };
  if (!ex.plan) return now;
  const second = begins.indexOf(entry, begins[lead] === entry ? lead + 1 : 0);
  const theme = unknown ? [] : notes.map((r) => ({ n: r.n, start: r.start - notes[0].start, end: r.end - notes[0].start }));
  const edges = [ex.final, nameAt(note(ex.final + '4').step + 4)[0]];
  const { form, late } = unknown ? { form: [] } : answerTo(ex, theme, edges, sung[second].filter((r) => r.n && r.start >= entry));
  return { ...now, plan: { ...ex.plan, begins, forms: [theme, form], need: unknown ? Infinity : need, unknown, edges, second, late } };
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
