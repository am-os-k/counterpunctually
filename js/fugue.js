// Simple fugues in two voices: what the rules of imitation don't know yet.
//
// A fugue is an imitation (see imitation.js) in which one theme comes back in several rounds. A piece in
// content/exercises/fugue2.json has its "theme" and its "answer", the "voices", and its "rounds": the bar in which each voice
// brings the theme, and the bar in which the round closes. An exercise is one of the rounds, or the whole piece. The themes in
// fugue2-themes.json only have an answer.
//
// Fux says that a fugue keeps the mode, and "mostly" the tones and semitones as well (1725, p. 143). So the first answer has to
// have the right ones, and a later entry with others gets a remark. The first note may be shorter or longer, and after the
// first round the others may too: Fux does it himself in the second round in G, and he praises it for the last one (p. 149).
// "sung" is what imitation.js makes of both voices: { n, start, end } in eighth notes, and a rest has no n.
// The words are in content/en/fugue2.json.

import { note, interval } from './music.js';

const CELLS = 8, NAMES = ['upper', 'lower'];
const LETTERS = { w: 8, h: 4, q: 2, e: 1 };

// Where a round may close: Fux pp. 146-151, and Bellermann pp. 328 and 332 for Phrygian and Mixolydian.
export const CLOSES = [{ D: 'A', E: 'CA', F: 'C', G: 'D', A: 'E', C: 'G' }, { D: 'F', E: 'G', F: 'A', G: 'BAC', A: 'C', C: 'E' }];

// "D4:w F4:w~ F4:h E4:h." -> [{ n, start, end }]
export function melodyOf(text) {
  const notes = [];
  let cell = 0, held = false;
  for (const word of text.split(' ')) {
    const [, name, letter, dot, tie] = /^([A-G][#b]?\d):([whqe])(\.?)(~?)$/.exec(word), start = cell;
    cell += LETTERS[letter] * (dot ? 1.5 : 1);
    if (held) notes.at(-1).end = cell;
    else notes.push({ n: note(name), start, end: cell });
    held = Boolean(tie);
  }
  return notes;
}
// The other way round, bar by bar. The last note fills its bar, and the next one too if it doesn't begin on the first beat,
// because an exercise ends with a whole bar.
const PIECES = [[8, 'w'], [6, 'h.'], [4, 'h'], [2, 'q'], [1, 'e']];
function barsFrom(notes) {
  const bars = [], last = notes.at(-1).start, total = (Math.ceil(last / CELLS) + 1) * CELLS;
  notes.forEach(({ n, start, end }, i) => {
    for (let at = start, stop = i === notes.length - 1 ? total : end; at < stop;) {
      const room = Math.min(stop - at, CELLS - (at % CELLS)), [length, letter] = PIECES.find(([size]) => size <= room);
      (bars[Math.floor(at / CELLS)] ??= []).push(`${n.name}:${letter}${at + length < stop ? '~' : ''}`);
      at += length;
    }
  });
  return bars.map((bar) => bar.join(' '));
}

// A theme by itself: one voice sings it, and you write the answer in the other.
export function answerOf({ theme, answer, ...about }) {
  const [first, second] = [theme, answer].map(melodyOf), low = first[0].n.midi < second[0].n.midi;
  const a = barsFrom(first), b = barsFrom(second), rests = (bars) => bars.map(() => 'r:w');
  const lead = [...a, ...rests(b)].join(' | '), follow = [...rests(a), ...b].join(' | '), enter = a.length * CELLS;
  return {
    ...about, imitation: true, part: true, leads: low ? 'lower' : 'upper', write: [low ? 'upper' : 'lower'],
    voices: low ? { upper: follow, lower: lead } : { upper: lead, lower: follow },
    fugue: { theme, answer, round: 1, alone: true, enters: low ? { upper: enter, lower: 0 } : { upper: 0, lower: enter } },
  };
}

const barsOf = (voice) => voice.split(' | ');
const cellOf = (bar) => (bar - 1) * CELLS; // bar 12.5 is the middle of bar 12

// One round of a piece as an exercise: from the close before it to its own close, where both voices get a whole note.
export function roundOf(piece, number, write) {
  const { rounds, theme, answer, voices, ...about } = piece;
  const { enters, close } = rounds[number - 1], first = number > 1 ? rounds[number - 2].close : 1, last = number === rounds.length;
  const cut = (voice) => { const bars = barsOf(voice).slice(first - 1, close); return [...bars.slice(0, -1), last ? bars.at(-1) : bars.at(-1).split(/[: ]/)[0] + ':w'].join(' | '); };
  const cells = Object.fromEntries(NAMES.map((name) => [name, cellOf(enters[name] - first + 1)]));
  const leads = cells.upper < cells.lower ? 'upper' : 'lower', follows = leads === 'upper' ? 'lower' : 'upper';
  return {
    ...about, id: `${piece.id}-${number}${write === 'both' ? '-both' : ''}`, of: piece.id, voices: { upper: cut(voices.upper), lower: cut(voices.lower) }, leads,
    ...(write !== 'both' && { write: [follows] }), fugue: { theme, answer, round: number, last, enters: cells, bars: [first, close] },
  };
}
// The whole piece. The theme is given, and the rest is yours.
export function wholeOf(piece) {
  const { rounds, theme, answer, ...about } = piece, { enters } = rounds[0];
  return { ...about, id: `${piece.id}-whole`, of: piece.id, leads: enters.upper < enters.lower ? 'upper' : 'lower', fugue: { theme, answer, whole: true, enters: { upper: cellOf(enters.upper), lower: cellOf(enters.lower) }, bars: [1, rounds.at(-1).close] } };
}

// What makeExercise needs to know: where the voices enter, and both forms of the theme.
export function planOf({ theme, answer, enters, ...more }) {
  const forms = [melodyOf(theme), melodyOf(answer)];
  return { ...more, forms, begins: enters && NAMES.map((name) => enters[name]), need: forms[0].length };
}

const midis = (form, k) => form[k].n.midi - form[0].n.midi;
const stepsIn = (form, k) => form[k].n.step - form[0].n.step;
const isFree = ({ round }) => round > 1; // after the first round the lengths may change

// How much of the theme does a voice sing from this time on? { count, form, why, tone, notes }: "form" is 0 for the theme and 1 for
// the answer. "why" says what is different at the next note: "step" or "length". "tone" is the first note that makes a whole tone
// of a semitone, or the reverse.
export function themeAt(plan, notes, cell, only) {
  const from = notes.findIndex((r) => r.start === cell && r.n);
  if (from < 0) return { count: 0, notes: [] };
  const here = notes.slice(from), found = plan.forms.map((form, k) => ({ form: k, ...compare(form, here, isFree(plan)) }));
  if (only !== undefined) return found[only];
  return found.reduce((a, b) => (b.count > a.count || (b.count === a.count && a.tone && !b.tone) ? b : a));
}
function compare(form, here, free) {
  const sung = [here[0]];
  let tone;
  const end = (why) => ({ count: sung.length, why, tone, notes: sung });
  for (let k = 1; k < form.length; k++) {
    const last = sung.at(-1), is = here[k], lasts = form[k].start - form[k - 1].start;
    if (!is || last.end !== is.start) return !free && k > 1 && (is ? is.start : last.end) - last.start > lasts ? end('length') : end(); // an empty place
    if (!is.n) return end('length'); // a rest inside the theme
    if (is.n.step - here[0].n.step !== stepsIn(form, k)) return end('step');
    if (!free && k > 1 && last.end - last.start !== lasts) return end('length');
    if (is.n.midi - here[0].n.midi !== midis(form, k)) tone ??= is;
    sung.push(is);
  }
  return end();
}

// Every time the theme is heard: { voice, form, start, notes, tone }. Other lengths only count once both voices have had it.
export function entriesIn(plan, sung) {
  const starts = sung.flatMap((notes, voice) => notes.flatMap((r) => (r.n ? { voice, start: r.start } : []))).sort((a, b) => a.start - b.start);
  const all = [];
  for (const { voice, start } of starts) {
    if (all.some((e) => e.voice === voice && e.notes.some((r) => r.start === start))) continue; // inside another one
    const same = themeAt({ ...plan, round: 0 }, sung[voice], start), late = plan.round ? isFree(plan) : all.length >= 2;
    const found = same.count === plan.need ? same : late ? themeAt({ ...plan, round: 2 }, sung[voice], start) : same;
    if (found.count === plan.need && isLongEnough(plan, found)) all.push({ voice, start, ...found });
  }
  return all;
}
// Shortened, but still the theme: no note loses more than half of its length.
const isLongEnough = ({ forms }, { form, notes }) => notes.slice(1, -1).every((r, k) => 2 * (r.end - r.start) >= forms[form][k + 1].end - forms[form][k + 1].start);

// The notes that show the theme, for each voice. The entry you are writing counts as soon as it can be heard.
export function themeNotes(ex, sung) {
  const all = entriesIn(ex.plan, sung).map(({ voice, notes }) => ({ voice, notes }));
  ex.plan.begins?.forEach((cell, voice) => { const { count, notes } = themeAt(ex.plan, sung[voice], cell); if (count > 2) all.push({ voice, notes }); });
  return NAMES.map((_, v) => all.filter((e) => e.voice === v).flatMap((e) => e.notes));
}

// Is this the place where a voice brings the theme? A big leap may lead there, in place of a rest (p. 146).
export const isEntry = (ex, sung, voice, cell) => ex.plan.begins?.[voice] === cell || (!ex.plan.round && (entriesIn(ex.plan, sung).some((e) => e.voice === voice && e.start === cell) || isBegun(ex.plan, sung[voice], cell)));
// While you write, the last few notes may be the beginning of the theme.
function isBegun(plan, notes, cell) {
  const { count, why } = themeAt({ ...plan, round: 2 }, notes, cell), from = notes.findIndex((r) => r.start === cell);
  return !why && count < plan.need && !notes[from + count];
}

const letterOf = (n) => n.name.slice(0, -1);

// The entry that you write: the voice that follows.
export function entryMarks(ex, sung) {
  const v = 1 - ex.lead, { plan } = ex, cell = plan.begins[v], notes = sung[v];
  const first = notes.find((r) => r.start === cell), add = (id, at) => [{ id, level: 'mistake', cell: at, voices: [v] }];
  if (!first?.n) return first ? add('fgStart', cell) : [];
  const opening = plan.whole || plan.round === 1;
  // In the first round only the answer will do. Later any place where the theme keeps its tones and semitones.
  if (opening && letterOf(first.n) !== letterOf(plan.forms[1][0].n)) return add('fgStart', cell);
  const { count, why, tone, notes: own } = themeAt(plan, notes, cell, opening ? 1 : undefined);
  if (tone) return [{ id: 'fgTone', level: opening ? 'mistake' : 'weak', cell: tone.start, voices: [v] }];
  if (count >= plan.need || !why) return [];
  const next = notes.find((r) => r.start === own.at(-1).end) ?? own.at(-1);
  return add(why === 'step' ? 'fgStep' : 'fgRhythm', next.start);
}
// The next note of the theme for the voice that follows, as toCome in imitation.js gives it.
export function noteToCome(ex, notes) {
  const cell = ex.plan.begins[1 - ex.lead], opening = ex.plan.whole || ex.plan.round === 1, free = isFree(ex.plan);
  const mine = notes.filter((r) => r.start >= cell), size = (r) => r.end - r.start;
  if (!mine.length) return notes.at(-1)?.end === cell || !cell ? [{ length: size(ex.plan.forms[1][0]) }] : [];
  return ex.plan.forms.flatMap((form, k) => {
    if (opening && !k) return [];
    const { count, why } = themeAt(ex.plan, notes, cell, k), last = mine.at(-1);
    if (count !== mine.length || why || count >= form.length) return [];
    const wants = form[count].start - form[count - 1].start, length = size(form[count]), step = mine[0].n.step + stepsIn(form, count);
    const more = !free && (count > 1 || size(last) < wants) ? wants - size(last) : 0;
    return (free ? [length, length / 2, length * 1.5] : [length]).filter((l) => Number.isInteger(l) && l <= CELLS * 1.5).map((l) => ({ step, length: l, more }));
  });
}

// Where both voices close by step into a unison or an octave: [{ cell, letter }].
export function closesIn(sung) {
  const at = (notes, cell) => notes.find((r) => r.n && r.start <= cell && cell < r.end);
  return sung[0].filter((r) => r.n && r.start && r.start % CELLS === 0).flatMap((r) => {
    const now = [r, sung[1].find((o) => o.n && o.start === r.start)], was = sung.map((notes) => at(notes, r.start - 1));
    if (!now[1] || !was[0] || !was[1] || interval(now[0].n, now[1].n).simple !== 1) return [];
    const { quality, simple } = interval(was[0].n, was[1].n);
    const right = (quality === 'M' && simple === 6) || (quality === 'm' && simple === 3);
    return right && now.every((o, v) => Math.abs(o.n.step - was[v].n.step) === 1) ? [{ cell: r.start, letter: letterOf(now[1].n) }] : [];
  });
}

// The remarks on the finished round or piece.
export function planMarks(ex, sung) {
  const { plan } = ex, marks = [], end = (ex.cantus.length - 1) * CELLS;
  const all = entriesIn(plan, sung), closes = closesIn(sung).filter((c) => c.cell < end).map((c) => c.letter);
  const add = (id, level, cell, voices = [0, 1], more = {}) => marks.push({ id, level, cell, voices, ...more });
  // A voice that comes back from a rest brings the theme (Fux, p. 161).
  sung.forEach((notes, v) => notes.forEach((r, k) => {
    if (!r.n && k && notes[k + 1] && !all.some((e) => e.voice === v && e.start === r.end)) add('fgIdle', 'mistake', r.end, [v]);
  }));
  const wanted = plan.last || plan.whole ? ex.final : CLOSES[plan.round - 1]?.[ex.final];
  const last = sung[1].findLast((r) => r.n);
  if (wanted && last && !wanted.includes(letterOf(last.n))) add('fgClose', 'mistake', end, [0, 1], { wanted });
  if (!plan.whole) return marks;
  // Without a rest the theme should begin with a leap (p. 146).
  for (const { voice, start, tone } of all) {
    if (tone && start !== plan.begins[1 - ex.lead]) add('fgTone', 'weak', tone.start, [voice]);
    const before = sung[voice].find((r) => r.end === start && r.n), first = sung[voice].find((r) => r.start === start);
    if (before && Math.abs(before.n.step - first.n.step) < 2) add('fgLeap', 'weak', start, [voice]);
  }
  if ([0, 1].some((v) => all.filter((e) => e.voice === v).length < 3)) add('fgRounds', 'weak', end, [0, 1], { count: all.length });
  if (CLOSES.some((where) => !closes.some((letter) => where[ex.final].includes(letter)))) add('fgCloses', 'weak', end);
  const waits = all.flatMap((e, i) => (all[i + 1] && all[i + 1].voice !== e.voice ? all[i + 1].start - e.start : []));
  if (all.length > 3 && Math.min(...waits.slice(1)) >= waits[0]) add('fgTight', 'weak', end);
  return marks;
}
