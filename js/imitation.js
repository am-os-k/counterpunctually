// The rules of imitation: voices without a cantus firmus, each in a rhythm of its own. The second one follows the first.
//
// An exercise has both voices of a piece by an old teacher, as "voices": { upper, lower }. Each is written bar by bar:
// "r:w | A4:h. G4:q | F4:h~ | F4:h E4:h | F4:w". The letters are w, h, q and e for a whole, half, quarter and eighth note,
// "." makes it half as long again, "~" holds it over, and "r" is a rest.
// "leads" is the voice that begins, "write" lists the ones that are yours. When both are, the notes that the first voice
// sings alone are given.
//
// With "fugue" it is a round of a fugue, or a whole one: see fugue.js. A round can begin with bars that are given in both voices.
// A fugue can also have three or four voices, with the names that trio.js gives them. Then a dissonance is judged for each two
// voices, and between two that both lie above the lowest a fourth or a diminished fifth is free.
//
// With "canon" the second voice copies the first to the end, and you write only the first: see canon.js.
//
// With "open" it is a piece of your own: every voice is yours, and nothing is known but where each voice comes in.
// What the first voice sings alone is then the melody, or the theme, that the others take up. It grows while you write, and until you
// have "ended" it no rule about the ending counts. See open-piece.js.
//
// "part" is for a few bars by themselves: true for bars from the middle, "end" when the close is in them.
// The app shows it as an exercise in more than one voice, so much here has the shape that trio5.js has: your notes are in one
// row, voice after voice, and in a mark "bar", "from" and "places" are places in that row. A rest is an empty place that
// says so: { rest: true }. The bars in which a voice waits for its first note are rests too, and they are given. The rules look at whole notes, with everything that is held: { n, start, end }, counted in eighth
// notes. A rest is one of them, without n. The words are in content/en/imitation.json.

import { note, fromStep, interval, inKey, accidental, contradicts } from './music.js';
import { leapMark, shapeMarks, sortMarks, rangeAround, isAbout } from './melody.js';
import { motion, sameWay, perfectAgain } from './species1.js';
import { CELLS, REST, cellOf, sizeOf, cellsIn, tiesOf, toGrid, placesOf, put, sizeFor } from './rhythm.js';
import { rhythmMarks, waysOn } from './florid.js';
import { withPlaces, inOrder, namesOf, TWO } from './trio.js';
import { planCanon, moved, withCopy, isCopy, isFixed, isSettled } from './canon.js';
import { asWritten } from './open-piece.js';
import { planOf, entryMarks, noteToCome, planMarks, themeNotes, isEntry, isHeardAt } from './fugue.js';

const HALF = 4, QUARTER = 2, EIGHTH = 1;
export const LEAST = 4; // the shortest imitation by Fux or Bellermann has four notes
export const namesIn = (voices) => (Object.keys(voices).length === 2 ? TWO : namesOf(voices));
const LETTERS = { w: 8, h: 4, q: 2, e: 1 };
export { REST };

// "D4:w | r:h A4:h" -> [{ n, start, end }], and a rest without n.
export function read(score) {
  const notes = [];
  let cell = 0, held = false;
  for (const word of score.replaceAll('|', ' ').trim().split(/\s+/)) {
    const [, name, letter, dot, tie] = /^([A-G][#b]?\d|r):([whqe])(\.?)(~?)$/.exec(word);
    const start = cell;
    cell += LETTERS[letter] * (dot ? 1.5 : 1);
    if (held) notes.at(-1).end = cell;
    else notes.push({ ...(name !== 'r' && { n: note(name) }), start, end: cell });
    held = Boolean(tie);
  }
  return notes;
}

// The written pieces of one voice: { slots, line }. The rests before "begins" are given, so your own don't join them.
const piecesOf = (grid, begins) => placesOf(grid, 0, begins);
function gridOf(notes, bars) {
  const grid = Array(cellsIn(bars)).fill(null);
  let before = null;
  for (const { n, start, end } of notes) {
    grid.fill(!n ? REST : before?.n.midi === n.midi && before.end === start && before.start % HALF === 0 ? { ...n, again: true } : n, start, end);
    if (n) before = { n, start, end };
  }
  return grid;
}

export function makeExercise(data) {
  const names = namesIn(data.voices), sung = names.map((name) => read(data.voices[name]));
  const bars = Math.ceil(Math.max(...sung.map((notes) => notes.at(-1).end)) / CELLS);
  const plan = data.fugue && planOf(data.fugue, names);
  const begins = sung.map((notes, v) => plan?.begins?.[v] ?? notes.find((r) => r.n)?.start ?? 0); // where your part of each voice can begin
  const lead = data.leads ? names.indexOf(data.leads) : begins.indexOf(Math.min(...begins)), entry = begins.toSorted((a, b) => a - b)[1];
  // A few bars from the middle of a piece can end on a bar with several notes. It then stays as written, not one whole note.
  const cutOff = data.excerpt && sung.some((notes) => notes.filter((r) => r.end > (bars - 1) * CELLS).length > 1);
  const grids = sung.map((notes) => gridOf(notes, cutOff ? bars + 1 : bars).slice(0, cutOff ? bars * CELLS : undefined));
  const pieces = grids.map((grid, voice) => piecesOf(grid, begins[voice]));
  const own = (data.write ?? names).map((name) => names.indexOf(name)).sort();
  const slots = own.flatMap((voice) => pieces[voice].slots.map((slot) => ({ ...slot, voice })));
  const after = sung[lead].filter((r) => r.n && r.start >= begins[lead]);
  const alone = plan ? after.slice(0, plan.need) : after.filter((r) => r.start < entry); // what the first voice sings by itself, or the whole theme
  const theme = own.length > 1 && !data.whole && !data.open ? alone.at(-1).end : 0;
  const order = [lead, 1 - lead];
  const canon = data.canon && planCanon({ ...data.canon, ...(data.whole && { from: 1, to: undefined }) }, order.map((v) => begins[v]), order.map((v) => sung[v].find((r) => r.n).n));
  const home = sung.at(-1).findLast((r) => r.n).n;
  return {
    signature: 0, ...data, ...(cutOff && { cutOff }), trio: 5, imitation: true, names, own, moving: own[0], lead, entry, begins, theme, home,
    ...(plan && { plan }), ...(canon && { canon }), need: plan?.need ?? alone.length, aim: plan?.need ?? Math.max(LEAST, alone.length),
    final: data.final ?? home.name[0], cantus: Array(bars).fill(home),
    sung, voices: pieces.map(({ line }) => line), tracks: pieces.map((p) => p.slots), slots,
    starts: Object.fromEntries(own.map((voice) => [voice, slots.findIndex((s) => s.voice === voice)])),
    ranges: data.ranges ?? Object.fromEntries(own.map((voice) => [voice, rangeAround(sung[voice].filter((r) => r.n).map((r) => r.n))])),
    answer: data.open ? undefined : own.flatMap((voice) => pieces[voice].line),
    // What you find there when you begin, as the row in which a line is stored.
    given: own.flatMap((voice) => grids[voice].map((n, cell) => (cell < begins[voice] || (voice === lead && (cell < theme || (canon && !data.whole && (cell < canon.from || cell >= canon.to)))) ? n : null))),
  };
}
const isGivenAt = (ex, voice, cell) => cell < ex.begins[voice] || (voice === ex.lead && cell < ex.theme) || isFixed(ex, voice, cell);
export const isGiven = (ex, { voice, ...slot }) => isGivenAt(ex, voice, cellOf(slot));
export const isCopied = (ex, { voice, ...slot }) => isCopy(ex, voice, cellOf(slot)); // written by the canon itself

const goesOn = (ex) => Boolean(ex.open) && !ex.ended; // a piece of your own that hasn't ended yet
const lastBar = (ex) => (ex.cantus.length - 1) * CELLS; // where the last bar begins
const endOf = (ex) => (goesOn(ex) ? Infinity : lastBar(ex)); // the same for the rules, that know nothing of an end until you say where it is
const size = (r) => r.end - r.start;
const lineOf = (ex, line, v) => (ex.own.includes(v) ? line.slice(ex.starts[v], ex.starts[v] + ex.tracks[v].length) : ex.voices[v]);

// The notes and rests of all voices. An empty place is a gap.
export const sungIn = (ex, line) => ex.names.map((_, v) => {
  const notes = [], mine = lineOf(ex, line, v), ties = tiesOf(ex.tracks[v], mine);
  ex.tracks[v].forEach((slot, i) => {
    if (!mine[i] && !slot.rest) return;
    const start = cellOf(slot), end = start + sizeOf(slot), last = notes.at(-1);
    if (ties[i] || (slot.rest && last && !last.n && last.end === start)) last.end = end;
    else notes.push({ ...(mine[i] && { n: mine[i] }), start, end });
  });
  return notes;
});

const heardAt = (notes, cell) => notes.find((r) => r.start <= cell && cell < r.end && r.n) ?? null;
// The note right before or after this one: null when that place is still empty, and a rest has no n.
const beforeIt = (notes, r) => notes.find((x) => x.end === r.start) ?? null;
const afterIt = (notes, r) => notes.find((x) => x.start === r.end) ?? null;
const steps = (from, to) => (from?.n && to?.n ? to.n.step - from.n.step : null);

// ------------------------------------------------------- recognising the imitation

// The ways to follow a melody: which way the steps go, and how much longer or shorter the notes are.
const KINDS = { direct: [1, 1], inverted: [-1, 1], augmented: [1, 2], diminished: [1, 0.5] };

// How many notes of "first" does "second" copy, from its own first note on? "why" says what is different after that:
// "step", "length", or nothing while the rest isn't written yet. The first note may be shorter or longer: Fux does that himself.
function compare(first, second, [way, stretch]) {
  const a = first.filter((r) => r.n), b = [];
  for (const r of second) if (r.n) b.push(r);
  if (!a.length || !b.length) return { count: 0 };
  let count = 1;
  while (count < a.length) {
    const [was, is] = [a[count], b[count]], last = b[count - 1], model = a[count - 1];
    const lasts = (was.start - model.start) * stretch; // from one beginning to the next
    if (is && second.indexOf(is) - second.indexOf(last) !== first.indexOf(was) - first.indexOf(model)) return { count, why: 'length' }; // a rest too many, or too few
    if (is && last.end !== is.start && first.indexOf(was) - first.indexOf(model) === 1) return { count }; // an empty place
    if (count > 1 && (is ? is.start - last.start !== lasts : size(last) > lasts)) return { count, why: is && is.n.step - b[0].n.step !== way * (was.n.step - a[0].n.step) ? 'step' : 'length' };
    if (!is) return { count };
    if (is.n.step - b[0].n.step !== way * (was.n.step - a[0].n.step)) return { count, why: 'step' };
    count++;
  }
  return { count };
}

// What the second voice does with the melody of the first: { kind, count, why, interval, above, delay, strict }, or null
// before it has begun. "count" says how many notes are the same, "delay" is counted in eighth notes.
export function imitationIn(ex, sung) {
  const first = sung[ex.lead], second = sung[1 - ex.lead];
  const [a, b] = [first, second].map((notes) => notes.filter((r) => r.n));
  if (!a.length || !b.length || b[0].start !== ex.entry) return null;
  const found = Object.entries(KINDS).map(([kind, way]) => ({ kind, ...compare(first, second, way) })).reduce((x, y) => (y.count > x.count ? y : x));
  const exact = a.slice(1, found.count).every((r, i) => Math.abs(r.n.midi - a[i].n.midi) === Math.abs(b[i + 1].n.midi - b[i].n.midi));
  return { ...found, interval: interval(a[0].n, b[0].n), above: b[0].n.midi > a[0].n.midi, delay: b[0].start - a[0].start, strict: exact };
}

// The notes that belong to the copy, in both voices, as places in the line. "given" are the ones in a voice that isn't yours.
// In a fugue it is the theme, each time that it comes.
export function copied(open, line) {
  const sung = sungIn(open, line), ex = asWritten(open, sung), found = !ex.plan && imitationIn(ex, sung);
  if (!ex.plan && (!found || found.count < LEAST)) return { own: [], given: [[], []] };
  const parts = ex.plan ? themeNotes(ex, sung) : sung.map((notes) => notes.filter((r) => r.n).slice(0, found.count));
  const cells = parts.map((part) => (slot) => part.some((r) => r.start <= cellOf(slot) && cellOf(slot) < r.end));
  return {
    own: ex.slots.flatMap((s, i) => (cells[s.voice](s) ? i : [])),
    given: ex.tracks.map((slots, v) => slots.flatMap((s, i) => (!ex.own.includes(v) && cells[v](s) ? i : []))),
  };
}

// In a canon every note has to follow, until the second voice goes free. Only a copy that is written by hand can be wrong.
function canonMarks(ex, sung) {
  const [first, second] = [sung[ex.lead], sung[1 - ex.lead]].map((notes) => notes.filter((r) => r.n));
  const { count, why } = compare(sung[ex.lead], sung[1 - ex.lead], KINDS.direct);
  const r = second[count];
  if (!ex.canon.loose || !r || !first[count] || !why || r.start >= ex.canon.free) return [];
  return [{ id: why === 'step' ? 'caStep' : 'caRhythm', level: 'mistake', cell: r.start, voices: [1 - ex.lead] }];
}

function copyMarks(ex, sung) {
  if (ex.plan) return ex.plan.begins ? entryMarks(ex, sung) : [];
  if (ex.canon) return canonMarks(ex, sung);
  const found = imitationIn(ex, sung);
  if (ex.unknown) return []; // nothing to copy yet
  const follow = 1 - ex.lead, notes = sung[follow].filter((r) => r.n);
  if (!found || found.count >= ex.aim || (!found.why && notes.at(-1).end <= endOf(ex))) return []; // enough, or it isn't finished yet
  const r = notes[found.count] ?? notes.at(-1);
  // Bellermann asks for as much as the first voice sang alone (p. 287). That a copy has four notes comes only from the old pieces.
  const id = found.why === 'step' ? 'imStep' : 'imRhythm', at = { cell: r.start, voices: [follow] };
  return [found.count < ex.need ? { id, level: 'mistake', ...at } : { id: id + 'Short', level: 'weak', ...at }];
}

// ------------------------------------------------------- the two voices together

// A dissonance in passing: it comes by step and goes on by step, away from the first beat. True, false or "back" when it turns.
function passes(notes, r) {
  const next = afterIt(notes, r), into = steps(beforeIt(notes, r), r), out = steps(r, next);
  if (r.start % CELLS === 0 || Math.abs(into) !== 1) return false;
  if (!next) return true; // the next note is still to come
  if (out === into) return true;
  if (into === -1 && out === -2 && size(r) === QUARTER) return true; // the cambiata
  if (Math.abs(out) !== 1) return false;
  return size(r) === EIGHTH && r.start % 2 === 1 ? true : 'back';
}

// Where does the held note go? It steps down, at once or after one quarter note or two eighths in between.
function resolves(notes, r) {
  const next = afterIt(notes, r);
  if (!next) return true;
  if (steps(r, next) === -1) return true;
  if (!next.n || size(next) > QUARTER) return false;
  const later = afterIt(notes, next);
  if (!later || steps(r, later) === -1) return true;
  const last = size(next) === EIGHTH && size(later) === EIGHTH ? afterIt(notes, later) : undefined;
  return last === null || steps(r, last) === -1;
}

// "from" leaves out what came before that time. Two voices that aren't yours have no marks.
function pairMarks(ex, sung, from = 0) {
  const marks = [], end = endOf(ex), many = sung.length > 2;
  const times = [...new Set(sung.flatMap((notes) => notes.map((r) => r.start)))].filter((t) => t >= from).sort((a, b) => a - b);
  const heard = new Map(), at = (t) => heard.get(t) ?? heard.set(t, sung.map((notes) => heardAt(notes, t))).get(t);
  const pairs = sung.flatMap((_, b) => sung.slice(0, b).map((_, a) => [a, b])).filter((pair) => pair.some((v) => ex.own.includes(v)));
  // In a piece of your own: does one of the voices below still get its note here?
  const isWaiting = (t, b) => Boolean(ex.open) && sung.some((notes, v) => v > b && notes.some((r) => r.n && r.start < t) && !notes.some((r) => r.start <= t && t < r.end));
  // Do these two clash? Above the lowest voice a fourth and a diminished fifth are free.
  const clashAt = (t, [a, b]) => {
    const now = at(t), iv = now[a] && now[b] && interval(now[a].n, now[b].n);
    return iv?.kind === 'dissonant' && !(many && [4, 5].includes(iv.simple) && (now.some((r) => r && r.n.midi < Math.min(now[a].n.midi, now[b].n.midi)) || isWaiting(t, b)));
  };
  for (const t of times) for (const pair of pairs) {
    const add = (id, level, cell, more = {}) => marks.push({ id, level, cell, voices: pair, ...more });
    const now = pair.map((v) => at(t)[v]);
    if (!now[0] || !now[1]) continue;
    const iv = interval(now[0].n, now[1].n), isNew = now.map((r) => r.start === t), last = t === end && ex.part !== true;
    if (!isNew[0] && !isNew[1]) continue;
    if (clashAt(t, pair)) {
      const ways = now.map((r, k) => isNew[k] && passes(sung[pair[k]], r));
      if (last) add(many ? 'fgEnd' : 'imEnd', 'mistake', t, { interval: iv });
      else if (ways.includes(true));
      else if (isNew[0] && isNew[1]) add(ways.includes('back') ? 'imTurn' : 'imClash', ways.includes('back') ? 'weak' : 'mistake', t, { interval: iv });
      else {
        const k = isNew[0] ? 1 : 0, holds = pair[k], held = now[k];
        // It was a consonance before, when it began or at least just now.
        // A fourth prepares itself when it comes by step while the lowest voice stays (Fux, p. 106; Bellermann, p. 220).
        const itself = many && iv.simple === 4 && Math.abs(steps(beforeIt(sung[holds], held), held)) === 1 && at(t - 1)[pair[1 - k]]?.n.step % 7 === now[1 - k].n.step % 7;
        const prepared = itself || [held.start, t - 1].some((cell) => !clashAt(cell, pair)), down = resolves(sung[holds], held);
        if (t % HALF === 0 && prepared && down);
        else if (ways.includes('back')) add('imTurn', 'weak', t, { interval: iv });
        else if (t % CELLS === 0 && !down) add('imResolve', 'mistake', t, { interval: iv, voices: [holds], next: held.end });
        else if (t % CELLS === 0 && !prepared) add('imUnprepared', 'mistake', t, { interval: iv, voices: [holds] });
        else add('imClash', 'mistake', t, { interval: iv });
      }
    } else if (last && !many && iv.simple !== 1) add('imEnd', 'mistake', t, { interval: iv });
    else if (iv.number > 13 && (!many || (pair[1] === pair[0] + 1 && pair[1] < sung.length - 1))) add('imApart', 'weak', t, { interval: iv });

    const was = pair.map((v) => at(t - 1)[v]);
    if (!was[0] || !was[1]) continue;
    // A cross relation: neither Fux nor Bellermann writes one in these pieces.
    const cross = isNew[0] && isNew[1] && [0, 1].find((v) => contradicts(was[v].n, now[1 - v].n));
    if (typeof cross === 'number') add('crossRelation', sung.length > 3 ? 'weak' : 'mistake', t, { back: t - 1, first: was[cross].n, then: now[1 - cross].n });
    const old = interval(was[0].n, was[1].n);
    if (iv.kind === 'perfect' && isNew[0] && isNew[1]) {
      const same = perfectAgain(old, iv);
      // With more voices the same direction into a perfect interval can't always be avoided (Fux, p. 82).
      if (sameWay(motion(was[0].n, now[0].n, was[1].n, now[1].n))) add(same ? 'imParallel' : 'imHidden', same || !many ? 'mistake' : 'weak', t, { interval: iv, back: t - 1 });
    }
    // Under both notes of a bar line lies the same perfect interval, with only small notes in between.
    const bar = pair.map((v) => at(t - CELLS)[v]);
    if (t % CELLS === 0 && iv.kind === 'perfect' && isNew[0] && isNew[1] && bar[0]?.start === t - CELLS && bar[1]?.start === t - CELLS && !marks.some((m) => m.cell === t && String(m.voices) === String(pair))) {
      const first = interval(bar[0].n, bar[1].n);
      if (perfectAgain(first, iv) && sameWay(motion(bar[0].n, now[0].n, bar[1].n, now[1].n))) add('imBeats', 'weak', t, { interval: iv, back: t - CELLS });
    }
    if (last && !many) {
      const right = old.quality === 'M' ? old.simple === 6 : old.quality === 'm' && old.simple === 3;
      if (iv.simple === 1 && !(right && now.every((r, v) => Math.abs(was[v].n.step - r.n.step) === 1))) add('imClose', 'mistake', t - 1, { interval: old });
    }
  }
  return marks;
}

// ------------------------------------------------------- each voice by itself

// The sharps for a close, and B flat. With a flat at the clef the raised B is the natural one.
const SHARPS = ['C#', 'F#', 'G#'];
const isRaised = (ex, n) => accidental(ex.signature, n) === 1 && (SHARPS.includes(n.name.slice(0, -1)) || (ex.signature < 0 && n.name[0] === 'B'));
const isSoft = (ex, n) => !ex.signature && n.alter === -1 && n.step % 7 === 6;

// In guided mode a sharp is only offered near the close, or in a strict copy.
function isEarly(ex, sung, v, cell, n) {
  if (ex.plan) return false; // Fux allows them wherever the theme goes on freely (p. 147)
  if (!isRaised(ex, n) || cell >= endOf(ex) - 2 * CELLS) return false;
  const [a, b] = [sung[ex.lead], sung[1 - ex.lead]].map((notes) => notes.find((r) => r.n)?.n);
  const way = a && b && interval(a, b);
  if (v === ex.lead || way?.quality !== 'P') return true;
  return !sung[ex.lead].some((r) => r.n && r.n.step - a.step === n.step - b.step && r.n.midi - a.midi === n.midi - b.midi);
}

function noteMarks(ex, sung, v, r) {
  const marks = [], notes = sung[v];
  if (!r.n) return marks;
  const add = (id, level, more = {}) => marks.push({ id, level, cell: r.start, voices: [v], ...more });
  const p = beforeIt(notes, r), next = afterIt(notes, r), isLast = ex.part !== true && r.start === endOf(ex);
  if (accidental(ex.signature, r.n) && !isRaised(ex, r.n) && !isSoft(ex, r.n) && !(ex.plan && themeNotes(ex, sung)[v].some((o) => o.start === r.start))) add('imForeign', 'mistake');
  if (isRaised(ex, r.n) && next?.n && next.n.midi !== r.n.midi + 1) add('imSharp', 'weak');
  if (!isLast) rhythmMarks({ r, p: p?.n ? p : null }, (id, level) => ['eighthsPlace', 'eighthAlone', 'weakHeld'].includes(id) && add(id, level));
  if (!p?.n) return marks;
  if (p.n.midi === r.n.midi) {
    const q = beforeIt(notes, p); // played again after an early resolution
    if (!(size(p) === QUARTER && p.start % HALF === QUARTER && steps(q, p) === -1)) add('imRepeat', 'weak', { back: p.start });
    return marks;
  }
  const leap = leapMark(p.n, r.n);
  if (leap && ex.plan && leap.id !== 'chromaticStep' && leap.interval.number <= 8 && isEntry(ex, sung, v, r.start)) {
    // In a fugue of your own only you know whether the theme begins here. As long as it can't be heard yet, that is worth a remark.
    if (ex.plan.open && !isHeardAt(ex, sung, v, r.start)) add('fgMaybe', 'weak', { interval: leap.interval, back: p.end - 1 });
    return marks;
  }
  // With more voices Fux leaps a diminished fourth, up from a leading note.
  if (leap) add(leap.id, ex.plan?.many && leap.id === 'awkwardLeap' && leap.interval.simple === 4 && leap.interval.quality === 'd' ? 'weak' : leap.level, { interval: leap.interval, back: p.end - 1 });
  else if (Math.abs(steps(p, r)) > 1 && (size(p) === EIGHTH || size(r) === EIGHTH)) add('eighthsLeap', 'weak', { back: p.end - 1 });
  return marks;
}

// A voice comes back from a rest. Does it bring something that is heard elsewhere too? Three notes are enough to tell.
function isIdle(sung, v, k) {
  const part = sung[v].slice(k, k + 3);
  if (part.length < 3 || part.some((r) => !r.n)) return true;
  return !sung.some((notes, other) => notes.some((_, i) => {
    const there = notes.slice(i, i + 3);
    if ((other === v && i === k) || there.length < 3 || there.some((r) => !r.n)) return false;
    return [1, 2].every((j) => steps(there[0], there[j]) === steps(part[0], part[j])) && there[2].start - there[1].start === part[2].start - part[1].start;
  }));
}

// The shape of each voice. A rest, a gap or a new entry of the theme ends the line, and there nobody knows yet how it goes on.
function lineMarks(ex, sung) {
  return sung.flatMap((notes, v) => {
    const row = notes.flatMap((r, k) => (k && (notes[k - 1].end < r.start || (ex.plan && r.n && isEntry(ex, sung, v, r.start))) ? [null, r] : [r]));
    if (row.length && row.at(-1).end <= endOf(ex)) row.push(null);
    return shapeMarks(row.map((r) => r?.n ?? null)).filter((m) => ['leapNotTurned', 'twoLeaps', 'tritoneOutline'].includes(m.id))
      .map((m) => ({ id: m.id, level: 'weak', interval: m.interval, cell: row[m.bar].start, voices: [v], all: m.bars.map((k) => row[k].start) }));
  });
}

// The remarks on the whole piece, when nothing is empty anymore.
function wholeMarks(ex, sung) {
  const marks = [];
  sung.forEach((notes, v) => {
    notes.forEach((r, k) => {
      if (!ex.plan && !r.n && k && notes[k + 1] && isIdle(sung, v, k + 1)) marks.push({ id: 'imIdle', level: 'weak', cell: r.end, voices: [v] });
    });
  });
  if (ex.plan) marks.push(...planMarks(ex, sung));
  const times = [...new Set(sung.flatMap((notes) => notes.filter((r) => r.n).map((r) => r.start)))].filter((t) => t >= ex.entry).sort((a, b) => a - b), all = sung.map((_, v) => v);
  times.forEach((t, i) => i && t - times[i - 1] > CELLS && marks.push({ id: 'imStill', level: 'weak', cell: times[i - 1], voices: all }));
  return marks;
}

// ------------------------------------------------------------ public parts

const placeAt = (ex, v, cell) => (!ex.own.includes(v) ? -1 : ex.slots.findIndex((s) => s.voice === v && cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s)));

// Times become places in your line. A mark about the given voice alone isn't yours.
function placed(ex, sung, { cell, back, next, all, ...mark }) {
  const at = (time) => mark.voices.map((v) => placeAt(ex, v, time)).filter((p) => p >= 0);
  const here = at(cell);
  if (!here.length) return null;
  if (ex.canon) {
    // Nothing that you wrote, so it isn't about you. Otherwise the mark stands where you can change something, if there is such a place.
    const slotOf = (p) => [ex.slots[p].voice, cellOf(ex.slots[p])];
    if ([...here, ...[back, next].flatMap((time) => (time === undefined ? [] : at(time)))].every((p) => isSettled(ex, ...slotOf(p), (voice, c) => isGivenAt(ex, voice, c)))) return null;
    here.sort((a, b) => isGivenAt(ex, ...slotOf(a)) - isGivenAt(ex, ...slotOf(b)));
  }
  const others = [back, next].flatMap((time) => (time === undefined ? [] : at(time)));
  const bar = here.find((p) => cellOf(ex.slots[p]) === cell) ?? here[0];
  return { ...mark, bar, places: [...new Set([...here, ...others])], ...(all && { bars: all.flatMap(at) }), ...(back !== undefined && at(back).length && { from: placeAt(ex, ex.slots[bar].voice, back) }) };
}

export function check(open, line) {
  const sung = sungIn(open, line), ex = asWritten(open, sung);
  const marks = [...(ex.part && !ex.plan && !ex.canon ? [] : copyMarks(ex, sung)), ...pairMarks(ex, sung), ...sung.flatMap((notes, v) => notes.flatMap((r) => noteMarks(ex, sung, v, r))), ...lineMarks(ex, sung)];
  // In a piece of your own nothing is given, so one voice has to begin alone.
  if (ex.open && !ex.canon && ex.entry === ex.begins[ex.lead]) marks.push({ id: 'imAlone', level: 'mistake', cell: ex.entry, voices: ex.names.map((_, v) => v).filter((v) => ex.begins[v] === ex.entry) });
  const full = ex.slots.every((s, i) => line[i] || s.rest);
  if (full && (!ex.part || ex.plan?.many)) marks.push(...wholeMarks(ex, sung));
  return inOrder(ex, sortMarks(marks.map((m) => placed(ex, sung, m)).filter(Boolean), full));
}

export function candidates(ex, i = 0) {
  const [low, high] = ex.ranges[ex.slots[i].voice].map((name) => note(name).step);
  const list = [];
  for (let step = low; step <= high; step++) {
    const plain = inKey(ex.signature, step);
    list.push(plain);
    if (!ex.signature && step % 7 === 6) list.push(fromStep(step, -1));
    const raised = plain.alter < 1 && fromStep(step, plain.alter + 1);
    if (raised && isRaised(ex, raised)) list.push(raised);
  }
  return list;
}

// The note that comes next in the copy: { steps, length } for each way to follow the first voice that is still open,
// or nothing when enough has been copied.
function toCome(ex, sung, until = ex.need, v = 1 - ex.lead) {
  if (ex.plan) return noteToCome(ex, sung[v], v);
  const first = sung[ex.lead].filter((r) => r.n), mine = sung[1 - ex.lead], count = mine.filter((r) => r.n).length;
  if (!count) return first[0] ? [{ length: size(first[0]) }] : [];
  if (count >= until || !first[count]) return [];
  return Object.values(KINDS).filter((way) => { const { count: same, why } = compare(sung[ex.lead], mine, way); return same === count && !why; }).map(([way, stretch]) => {
    const opening = mine.find((r) => r.n).n, last = mine.at(-1), wants = (first[count].start - first[count - 1].start) * stretch;
    return { step: opening.step + way * (first[count].n.step - first[0].n.step), length: size(first[count]) * stretch, more: count > 1 || size(last) < wants ? wants - size(last) : 0 };
  });
}
const joined = (notes) => notes.every((r, k) => r.start === (k ? notes[k - 1].end : 0)); // nothing left empty in between
// How long the next note of the copy is, when this is its place, or how much longer the one before it still sounds.
export function lengthToCome(open, line, i) {
  const next = nextInCopy(open, line, i);
  return !next ? null : next.more > 0 ? next.more : next.length;
}
function nextInCopy(open, line, i) {
  const cell = cellOf(open.slots[i]), { voice: v } = open.slots[i];
  const sung = sungIn(open, line), ex = asWritten(open, sung);
  if (open.open && !open.canon && !sung[v].some((r) => r.n)) { const first = sung[ex.lead].find((r) => r.n); return first ? { length: size(first) } : null; } // it comes in here
  if (v === ex.lead || (ex.plan && ex.plan.begins?.[v] === undefined)) return null;
  sung[v] = sung[v].filter((r) => r.end <= cell);
  if (!joined(sung[v]) || sung[v].at(-1)?.end !== cell) return null;
  return toCome(ex, sung, ex.aim, v)[0] ?? null;
}

// The second voice of a canon as it follows from these notes, with what is written after it goes free.
const echoOf = (ex, list, notes) => [
  ...(ex.entry ? [{ start: 0, end: ex.entry }] : []),
  ...list.flatMap(({ n, start, end }) => {
    const from = start + ex.canon.distance, to = Math.min(end + ex.canon.distance, ex.canon.free);
    return from < to ? { ...(n && { n: moved(ex, n) }), start: from, end: to } : [];
  }),
  ...notes.filter((r) => r.start >= ex.canon.free),
];

// Can the line still be finished after these notes? Or, with "until", can it go on up to that time? It looks for one way, with plain
// rhythms. Only for one voice: when it is the only one of yours. In a piece of your own "rest" are the voices that have to get there after
// it, each one with what the others have found.
// Nearly always it finds one at once. After this many tries it stops looking, and the note may stay.
const TRIES = 3000, FEWER = 1200; // fewer in a piece of your own, where all voices count
const memory = new WeakMap(); // what was worked out before, for each exercise
function canFinish(ex, sung, until, rest = [], budget = { left: ex.open ? FEWER : TRIES }) {
  const [v] = ex.own, end = until ?? endOf(ex), all = candidates(ex, ex.slots.findIndex((s) => s.voice === v));
  if (!memory.has(ex.voices)) memory.set(ex.voices, new Map());
  const others = ex.open ? sung.map((notes, k) => (k === v ? k : notes.map((r) => (r.n?.name ?? 'r') + r.start + '-' + r.end).join())).join('|') + [ex.need, until, ...rest].join('/') : '';
  if (!memory.get(ex.voices).has(others)) memory.get(ex.voices).set(others, new Map());
  const known = memory.get(ex.voices).get(others);
  const echoes = ex.open && ex.canon && v === ex.lead;
  const withMine = (list) => sung.map((notes, k) => (k === v ? list : echoes ? echoOf(ex, list, notes) : notes));
  const countOf = (list) => list.filter((r) => r.n && r.start >= ex.begins[v]).length; // the notes of the copy, and what follows
  // Until its fourth note you may still change how the answer of a fugue goes on. So up to there the theme is read again each time.
  const turns = ex.open && v === ex.plan?.second && countOf(sung[v]) < 3;
  const read = (now) => (turns ? { ...asWritten(ex, now), own: ex.own } : ex);
  const good = (list) => {
    if (budget.left-- <= 0) return true;
    const now = withMine(list), from = list.at(-3)?.start ?? 0;
    return ![...(countOf(list) <= ex.need + 2 ? copyMarks(read(now), now) : []), ...pairMarks(ex, now, from), ...list.slice(-2).flatMap((r) => noteMarks(ex, now, v, r))].some((m) => m.level === 'mistake');
  };
  // A fugue ends on the note of the mode, and with three or four voices there is more to its last bar: see planMarks.
  const closes = (now) => !(ex.open && ex.ended && ex.plan) || !now.every((notes) => notes.at(-1)?.end > end) || !planMarks(ex, now).some((m) => ['fgClose', 'fgEnd', 'fgLead'].includes(m.id));
  const isHome = (list) => !(ex.open && ex.ended && ex.plan) || v < sung.length - 1 || list.at(-1).start !== end || !list.at(-1).n || list.at(-1).n.name.slice(0, -1) === ex.final;
  const isThere = (list) => !rest.length ? closes(withMine(list)) : canFinish({ ...ex, own: [rest[0]] }, withMine(list), until, rest.slice(1), budget);
  const goOn = (list) => {
    const last = list.at(-1);
    if (budget.left <= 0) return true;
    const copying = v !== ex.lead && countOf(list) < ex.need && !(ex.plan && ex.plan.begins?.[v] === undefined);
    if (until && last.end >= until && !copying) return isThere(list); // a copy that has begun is seen to its end
    if (!until && last.end > end) return (last.start === end || last.end === end + CELLS) && isThere(list); // a new note there, or one that is held into it
    const key = [copying || echoes || rest.length ? list.map((r) => (r.n?.name ?? 'r') + r.start).join() : list.slice(-3).map((r) => (r.n?.name ?? 'r') + r.start).join(), last.end].join('|');
    if (known.has(key)) return known.get(key);
    const found = search(list, last, copying);
    if (budget.left > 0) known.set(key, found);
    return found;
  };
  const search = (list, last, copying) => {
    const add = (n, length) => { if (isEarly(ex, sung, v, last.end, n)) return false; const next = [...list, { n, start: last.end, end: last.end + length }]; return isHome(next) && good(next) && goOn(next); };
    if (!until && last.end === end) { const held = [...list.slice(0, -1), { ...last, end: end + CELLS }]; return all.some((n) => add(n, CELLS)) || (ex.plan?.many && Boolean(last.n) && good(held) && isThere(held)); }
    if (copying) {
      const now = withMine(list);
      return toCome(read(now), now, ex.need, v).some(({ step, length, more }) => {
        if (more > 0) { const held = [...list.slice(0, -1), { ...last, end: last.end + more }]; if (good(held) && goOn(held)) return true; if (countOf(list) > 1) return false; }
        return all.some((n) => n.step === step && add(n, length));
      });
    }
    const near = last.n ? [...all].sort((a, b) => Math.abs(a.midi - last.n.midi) - Math.abs(b.midi - last.n.midi)) : all;
    const long = ex.plan?.many && last.end % CELLS === 0 && last.end - last.start === CELLS ? [{ held: [...list.slice(0, -1), { ...last, end: last.end + CELLS }] }] : [];
    return [...waysOn(ex, list, ex.plan?.many), ...long].some(({ held, length }) => (held ? Boolean(last.n) && good(held) && goOn(held) : near.some((n) => n.midi !== last.n?.midi && add(n, length))));
  };
  return goOn(sung[v]);
}

// Can this voice go on after the note at this time? Only when that is its last one so far, with nothing empty before it.
function hasAWay(ex, sung, voice, cell) {
  const mine = sung[voice], last = mine.at(-1);
  if (!joined(mine) || cell < last.start || cell >= last.end || ex.plan?.alone) return true;
  if (!ex.open) return last.start === endOf(ex) || canFinish(ex, sung);
  const now = asWritten(ex, sung), running = goesOn(ex);
  // Without an ending it is enough when it can go on for another bar. The other voices have to get there with it, if they aren't there yet.
  const until = running ? (Math.floor(last.end / CELLS) + 1) * CELLS : undefined, end = until ?? endOf(ex) + CELLS;
  const goes = (notes, v) => !(ex.canon && running && v !== ex.lead) && joined(notes) && notes.some((r) => r.n) && (v === voice || notes.at(-1).end < end);
  const count = (v) => sung[v].filter((r) => r.n).length, copies = (v) => !ex.canon && v !== now.lead && count(v) < now.need;
  const [first, ...rest] = sung.flatMap((notes, v) => (goes(notes, v) ? v : [])).sort((a, b) => copies(b) - copies(a) || (b === voice) - (a === voice));
  return first === undefined || canFinish({ ...now, own: [first] }, sung, until, rest);
}

// May this note stand here, and if not, why? A new note gets the length ex.size, a note that is there keeps its own.
const verdicts = new WeakMap(); // in a piece of your own that takes longer, and the screen asks the same more than once
export function judge(ex, line, i, n) {
  if (!ex.open) return judged(ex, line, i, n);
  if (!verdicts.has(ex.slots)) verdicts.set(ex.slots, new Map());
  const known = verdicts.get(ex.slots), key = [i, n.name, n.held, n.again, ex.size, ...line.map((o) => o && [o.name, o.again ? 'again' : o.held ? 'held' : ''].join(''))].join();
  if (!known.has(key)) known.set(key, judged(ex, line, i, n));
  return known.get(key);
}
function judged(ex, line, i, n) {
  const { ex: now, line: written, place: here } = putIn(ex, line, i, n);
  const { mistakes, weak } = check(now, written);
  // In a canon this note comes back in the other voice, and has to fit there too.
  const echo = ex.canon && ex.slots[i].voice === ex.lead ? placeAt(now, 1 - ex.lead, cellOf(ex.slots[i]) + ex.canon.distance) : -1;
  const near = (m) => isAbout(m, here) || (echo >= 0 && isAbout(m, echo));
  const reasons = mistakes.filter(near);
  const { voice } = ex.slots[i];
  // A sharp belongs to a close. As long as the piece goes on, only you know whether that is near.
  const early = isEarly(ex, sungIn(now, written), voice, cellOf(ex.slots[i]), n), remarks = weak.filter(near);
  if (early && !goesOn(ex)) reasons.push({ id: 'imSharp', level: 'mistake', bar: here, places: [here], voices: [voice] });
  if (early && goesOn(ex)) remarks.unshift({ id: 'freeClose', level: 'weak', bar: here, places: [here], voices: [voice] });
  if (!reasons.length && (ex.own.length === 1 || ex.open)) {
    if (!hasAWay(now, sungIn(now, written), voice, cellOf(ex.slots[i]))) reasons.push({ id: goesOn(ex) ? 'freeStuck' : 'deadEnd', level: 'mistake', bar: here, places: [here] });
  }
  return { allowed: !reasons.length, reasons, weak: remarks };
}
export const openAt = (ex, line, i) => candidates(ex, i).filter((n) => judge(ex, line, i, n).allowed);

// The notes that sound together at this moment, or null for a rest.
export const chordAt = (ex, line, bar, at = 0) => ex.names.map((_, v) => {
  const cell = (bar + at) * CELLS, i = ex.tracks[v].findIndex((s) => cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s));
  return lineOf(ex, line, v)[i] ?? null;
});
// The lowest of them, when some voices may be silent.
export const lowestOf = (chord) => chord.filter(Boolean).reduce((a, b) => (a && a.midi < b.midi ? a : b), null);
export const isHeld = (ex, line, i) => tiesOf(ex.slots.filter((s) => s.voice === ex.slots[i].voice), lineOf(ex, line, ex.slots[i].voice))[i - ex.starts[ex.slots[i].voice]];

// ------------------------------------------------------- for the score

// What is held in a voice that isn't yours.
export const givenTies = (ex, v) => tiesOf(ex.tracks[v], ex.voices[v]);

// The intervals between the staves at every new note, and how the voices come into each bar. With more than two voices there is
// a row under each voice but the last, with its interval above the lowest note that sounds.
export function rowsOf(ex, line, isWrong) {
  const low = ex.names.length - 1;
  return ex.names.slice(0, -1).map((_, voice) => {
    // Where three or four voices move, only what begins in the voice above it or in the lowest one gets a label.
    const times = [...new Set((low > 1 ? [ex.tracks[voice], ex.tracks[low]] : ex.tracks).flatMap((slots) => slots.map(cellOf)))].sort((a, b) => a - b);
    const slots = times.map((t, k) => ({ bar: Math.floor(t / CELLS), at: (t % CELLS) / CELLS, length: t === lastBar(ex) && !ex.cutOff ? 1 : ((times[k + 1] ?? ex.cantus.length * CELLS) - t) / CELLS }));
    const pair = (chord) => [chord[voice], low > 1 ? lowestOf(chord) : chord[1]];
    return {
      slots,
      labels: slots.map(({ bar, at }, k) => {
        const [a, b] = pair(chordAt(ex, line, bar, at)), wrong = isWrong(times[k], undefined, voice);
        if (!a || !b || a === b || (times[k] % 2 && !wrong)) return null; // the second of two eighth notes has no room for one
        const iv = interval(a, b);
        return iv.kind === 'dissonant' && !wrong ? { ...iv, kind: 'passing' } : iv;
      }),
      motions: ex.cantus.map((_, bar) => {
        const [from, to] = [bar ? chordAt(ex, line, bar - 1, 0.99) : [], chordAt(ex, line, bar)];
        if (!bar || ![from, to].every((chord) => chord[voice] && chord[low])) return null;
        return { upper: Math.sign(to[voice].midi - from[voice].midi), lower: Math.sign(to[low].midi - from[low].midi), wrong: isWrong(bar * CELLS, /Parallel|Hidden/, voice) };
      }),
    };
  });
}

// ------------------------------------- the line as it is stored, and writing in it

export { withPlaces };
export const waits = (ex, row) => row; // the rests before a voice comes in are given
export const cellsOf = (ex) => ex.own.length * cellsIn(ex.cantus.length);
export const toRow = (ex, line) => ex.own.flatMap((v) => toGrid(ex.tracks[v], lineOf(ex, line, v).map((n, i) => (ex.tracks[v][i].rest ? REST : n)), ex.cantus.length));
export function fromRow(ex, stored) {
  const row = withCopy(ex, stored);
  const slots = [], line = [], long = cellsIn(ex.cantus.length);
  ex.own.forEach((voice, k) => {
    const written = piecesOf(row.slice(k * long, (k + 1) * long), ex.begins[voice]);
    slots.push(...written.slots.map((s) => ({ ...s, voice })));
    line.push(...written.line);
  });
  return { slots, line };
}

// Puts a note, a rest or null in place i of the line, and works out the places again.
export function putIn(ex, line, i, n, length = sizeFor(ex, line, i, n)) {
  const { voice } = ex.slots[i], cell = cellOf(ex.slots[i]);
  // The same note after a bar line goes on with the one before it when the copy asks for that.
  if (ex.open && n && !n.held && !n.again && cell % CELLS === 0 && !line[i] && ex.slots[i - 1]?.voice === voice && line[i - 1]?.midi === n.midi && nextInCopy(ex, line, i)?.more > 0) n = { ...n, held: true };
  const row = toRow(ex, line), long = cellsIn(ex.cantus.length), from = ex.own.indexOf(voice) * long;
  const before = row.slice(from, from + long), written = put(before, cell, length, n);
  // In a piece of your own a voice rests until its first note, and that is where you write it.
  if (ex.open && !ex.canon && n && n.midi !== REST.midi && !before.some((o) => o && o.midi !== REST.midi)) for (let c = 0; c < cell; c++) written[c] ??= REST;
  const next = fromRow(ex, [...row.slice(0, from), ...written, ...row.slice(from + long)]);
  const now = withPlaces(ex, next.slots);
  return { ex: now, line: next.line, place: placeAt(now, voice, cell) };
}
