// A piece of your own without a cantus firmus: every voice is yours, and the piece grows while you write.
//
// It has the shape that the exercises in js/trio.js have, also with two voices: your notes in one row, voice after voice.
// From second species on one voice, "moving", has the shorter notes and the others have whole notes.
// The last bar is never written in. Before you end the piece the app keeps empty bars after your last note, and what the rules say about
// an ending doesn't count: they look at the piece as if it went on. Once it has "ended", the last bar is the last one and all rules count.
//
// The rules are those of the species. Those for two voices want a melody and a line against it. Here the voice in whole notes is that melody.

import { note, interval } from './music.js';
import { leapMark, shapeMarks, sortMarks, isAbout } from './melody.js';
import * as species1 from './species1.js';
import * as shorter from './shorter.js';
import * as florid from './florid.js';
import * as three from './trio.js';
import * as three2 from './trio2.js';
import * as three3 from './trio3.js';
import * as three4 from './trio4.js';
import * as three5 from './trio5.js';
import * as four from './quartet.js';
import * as four2 from './quartet2.js';
import { CELLS, put, plainRhythm, slotsFrom } from './rhythm.js';

export const EMPTY = 2; // bars that wait behind the last one with a note
export const LEAST = 4; // bars that you see when you begin
// What each voice can sing, for two voices and for more. A little wider than in the exercises, because nothing else is given.
const ROOM = { upper: ['G3', 'A5'], lower: ['C3', 'D5'] };
const ROOMS = { upper: ['A3', 'G5'], middle: ['D3', 'D5'], lower: ['E2', 'E4'], first: ['C4', 'A5'], second: ['F3', 'D5'], third: ['C3', 'G4'], fourth: ['E2', 'D4'] };
export const roomOf = (names, voice) => (names.length === 2 ? ROOM : ROOMS)[names[voice]];
const COUNT = { 2: 2, 3: 4, 4: 2 };

// The places of a voice in a piece of this length.
function track(ex, voice, bars) {
  if (voice !== ex.moving) return Array.from({ length: bars }, (_, bar) => ({ bar, at: 0, length: 1, voice }));
  const slots = ex.trio === 5 ? slotsFrom(plainRhythm(bars)) : shorter.slotsOf(bars, ex.rest, COUNT[ex.trio]);
  return slots.map((slot) => ({ ...slot, voice }));
}

// data: { kind, trio, names, final, moving, rest, bars, ended }. "trio" is the species, with two voices as well.
export function makeExercise(data) {
  const { names, final, bars = LEAST } = data, own = names.map((_, voice) => voice);
  const home = note(final + (names.length === 2 ? 4 : 3));
  const ex = { signature: 0, ...data, open: true, own, moving: data.moving ? names.indexOf(data.moving) : -1, home, voices: names.map(() => null), cantus: Array(bars).fill(home), answer: null };
  ex.ranges = Object.fromEntries(own.map((voice) => [voice, roomOf(names, voice)]));
  return laid(ex, own.flatMap((voice) => track(ex, voice, bars)));
}
const laid = (ex, slots) => ({ ...ex, slots, tracks: ex.own.map((voice) => slots.filter((s) => s.voice === voice)), starts: Object.fromEntries(ex.own.map((voice) => [voice, slots.findIndex((s) => s.voice === voice)])) });
export const { withPlaces, candidates, isHome } = three;

// ------------------------------------------------------- longer and shorter

// How many bars the piece has now: up to the last one with a note, and what waits behind it.
export const written = (ex, line) => ex.slots.reduce((most, s, i) => (line[i] || (s.rest && ex.trio === 5 && s.bar) ? Math.max(most, s.bar + 1) : most), 0);
export const barsFor = (count) => Math.max(LEAST, count + EMPTY);

// The same notes in a piece of another length: { ex, line }. In the last bar every voice has one long note, so there a short note gets
// long, and a long one short when the piece goes on.
export function resized(ex, line, bars, ended = false) {
  const next = { ...makeExercise({ ...ex, moving: ex.names[ex.moving], bars, ended }), size: ex.size };
  if (ex.trio !== 5) {
    const at = new Map(ex.slots.map((s, i) => [`${s.voice} ${s.bar} ${s.at}`, line[i]]));
    return { ex: next, line: next.slots.map((s) => at.get(`${s.voice} ${s.bar} ${s.at}`) ?? null) };
  }
  const row = three5.toRow(ex, line), was = ex.cantus.length, long = (count, voice) => (voice === ex.moving ? (count - 1) * CELLS + 1 : count);
  let from = 0;
  const rows = ex.own.map((voice) => {
    const part = row.slice(from, from += long(was, voice)), size = long(bars, voice);
    const cut = Array.from({ length: size }, (_, i) => part[i] ?? null);
    if (voice !== ex.moving) return cut;
    if (size > part.length && part.at(-1)) return put(cut, part.length - 1, CELLS / 2, part.at(-1));
    return cut;
  });
  const { slots, line: notes } = three5.fromRow(next, rows.flat());
  return { ex: withPlaces(next, slots), line: notes };
}
// How long a stored row of this length is in bars, or null.
export function barsOf(ex, length) {
  for (let bars = 2; bars < 1000; bars++) {
    const cells = ex.trio === 5 ? (bars - 1) * CELLS + 1 + (ex.names.length - 1) * bars : ex.own.reduce((sum, voice) => sum + track(ex, voice, bars).length, 0);
    if (cells >= length) return cells === length ? bars : null;
  }
  return null;
}

// ------------------------------------------------------- what the rules look at

// The bars from "from" up to "to", as a piece that goes on on both sides. back[i]: where place i of it stands in the line, or -1.
const views = new WeakMap();
function view(ex, from, to) {
  if (!views.has(ex.slots)) views.set(ex.slots, new Map());
  const known = views.get(ex.slots), key = `${from} ${to} ${Boolean(ex.ended)}`;
  if (!known.has(key)) known.set(key, makeView(ex, from, to));
  return known.get(key);
}
function makeView(ex, from, to) {
  const before = from ? 2 : 0, goesOn = !ex.ended || to < ex.cantus.length, bars = before + to - from + (goesOn ? 3 : 0);
  const rest = from ? false : ex.rest, base = { ...ex, rest, cantus: Array(bars).fill(ex.home) };
  const slots = [], back = [];
  for (const voice of ex.own) {
    const mine = ex.slots.flatMap((s, i) => (s.voice === voice && s.bar >= from && s.bar < to ? [[s, i]] : []));
    for (const s of track(base, voice, bars)) if (s.bar < before || s.bar >= before + to - from) { slots.push([s, -1]); }
    for (const [s, i] of mine) {
      // The last bar of a piece that goes on is empty or has one long note. The rules want the usual places there.
      if (goesOn && voice === ex.moving && s.bar === ex.cantus.length - 1) track(base, voice, bars).filter((o) => o.bar === s.bar - from + before).forEach((o, k) => slots.push([o, k ? -1 : i]));
      else slots.push([{ ...s, bar: s.bar - from + before }, i]);
    }
  }
  slots.sort(([a], [b]) => a.voice - b.voice || a.bar - b.bar || a.at - b.at).forEach(([, i]) => back.push(i));
  return { ex: laid(base, slots.map(([s]) => s)), back };
}

const RULES = { 3: [three, three2, three3, three4, three5], 4: [four, four2, three3, three4, three5] };
const rulesOf = (ex) => (ex.names.length === 2 ? { check: checkTwo } : RULES[ex.names.length][ex.trio - 1]);

function marksIn(ex, line, from, to) {
  const seen = view(ex, from, to), { mistakes, weak } = rulesOf(ex).check(seen.ex, seen.back.map((i) => (i < 0 ? null : line[i])));
  const at = (i) => seen.back[i] ?? -1, all = (list) => list?.map(at).filter((i) => i >= 0);
  return [...mistakes, ...weak].map((m) => {
    const places = all(m.places ?? [m.bar]), bar = at(m.bar) >= 0 ? at(m.bar) : places?.[0];
    if (m.bar !== null && bar === undefined) return null;
    const before = m.from === undefined ? undefined : at(m.from);
    const { from: _, ...mark } = m;
    return { ...mark, bar: m.bar === null ? null : bar, places, ...(before >= 0 && { from: before }), ...(m.bars && { bars: all(m.bars) }), ...(m.own && { own: all(m.own) }) };
  }).filter(Boolean);
}

// As long as the piece is open, its last bars can be right for two reasons: because it goes on, or because it ends here.
// endings: the piece as it would be if it ended in one of these bars, each with the way back to the places it has now.
const spot = (s) => `${s.voice} ${s.bar} ${s.at}`;
function endings(ex, line, bars) {
  return bars.filter((count) => count > 2).map((count) => {
    const end = resized(ex, line, count, true), now = new Map(ex.slots.map((s, i) => [spot(s), i]));
    return { ...end, back: end.ex.slots.map((s) => now.get(spot(s))) };
  });
}
const moved = (back, m) => ({ ...m, bar: m.bar === null ? null : back[m.bar], ...(m.from !== undefined && { from: back[m.from] }), ...Object.fromEntries(['places', 'bars', 'own'].filter((key) => m[key]).map((key) => [key, m[key].map((i) => back[i])])) });

export function check(ex, line) {
  const open = checked(ex, line);
  if (ex.ended || !open.mistakes.length) return open;
  const count = written(ex, line);
  const [best] = endings(ex, line, [count, count + 1]).map(({ ex: end, line: notes, back }) => ({ back, ...checked(end, notes) }))
    .filter((r) => r.mistakes.length < open.mistakes.length).sort((a, b) => a.mistakes.length - b.mistakes.length);
  return best ? { full: false, mistakes: best.mistakes.map((m) => moved(best.back, m)), weak: best.weak.map((m) => moved(best.back, m)) } : open;
}
function checked(ex, line) {
  const full = line.every((n, i) => n || ex.slots[i].rest);
  return three.inOrder(ex, sortMarks(marksIn(ex, line, 0, ex.cantus.length), full && Boolean(ex.ended)));
}

// ------------------------------------------------------- two voices

const LEAPS = ['tritoneLeap', 'awkwardLeap', 'chromaticStep', 'tooWideLeap', 'seventhLeap', 'majorSixthLeap', 'sixthDown', 'sixthDown2', 'octaveDown'];
// What is about one voice alone. All other marks are about both.
const ALONE = [...LEAPS, 'leadingNoteUp', 'flatDown', 'repeated2', 'sameNote', 'twoLeaps', 'leapNotTurned', 'tritoneOutline', 'twoPeaks', 'manyLeaps', 'earlyLeadingNote', 'foreignNote', 'foreignNoteA', 'foreignNoteNoSharp', ...florid.ABOUT_LENGTHS];

export function checkTwo(ex, line) {
  const fast = ex.moving < 0 ? 0 : ex.moving, slow = 1 - fast, last = ex.cantus.length - 1;
  const of = (voice) => line.slice(ex.starts[voice], ex.starts[voice] + ex.tracks[voice].length);
  const long = of(slow), slots = ex.tracks[fast], mine = of(fast);
  const alone = (bar) => !long[bar];
  const against = {
    signature: ex.signature, final: ex.final, home: ex.home, above: fast < slow, species: ex.trio, slots, range: ex.ranges[fast],
    cantus: long.map((n) => n ?? ex.home),
  };
  const rules = ex.trio === 1 ? species1 : ex.trio === 5 ? florid : shorter;
  // Where the other voice is still empty, only the line itself can be right or wrong.
  const result = rules.check(against, mine.map((n, i) => (alone(slots[i].bar) ? null : n)));
  const place = (i) => ex.starts[fast] + i, there = (i) => ex.starts[slow] + slots[i].bar;
  const marks = [...result.mistakes, ...result.weak].filter((m) => !isRightClose(ex, long, mine, m)).map((m) => {
    if (m.bar === null) return m;
    const about = [...new Set([m.bar, ...(m.from !== undefined ? [m.from] : []), ...(m.bars ?? [])])], single = ALONE.includes(m.id);
    return { ...m, bar: place(m.bar), voices: single ? [fast] : [0, 1], places: [...about.map(place), ...(single ? [] : about.map(there))],
      ...(m.from !== undefined && { from: place(m.from) }), ...(m.bars && { bars: m.bars.map(place) }), ...(m.own && { own: m.own.map(place) }) };
  });
  marks.push(...sings(ex, slow, () => true), ...sings(ex, fast, (a, b) => alone(a) || alone(b)));
  if (!isEmpty(line, ex, 0) && !starts(ex, long[0], mine[0])) marks.push(atHome(ex, 'freeStart', 0));
  if (long[last] && mine.at(-1) && lower(long[last], mine.at(-1)).step % 7 !== ex.home.step % 7) marks.push(atHome(ex, 'freeEnd', last));
  return sortMarks(marks, line.every((n, i) => n || ex.slots[i].rest));

  // The steps of one voice, and in the slow one also its shape and the notes that don't belong to the mode.
  function sings(ex, voice, counts) {
    const notes = of(voice), from = ex.starts[voice], bars = ex.tracks[voice], found = [];
    const add = (mark, i) => found.push({ level: 'mistake', ...mark, bar: from + i, places: [from + i, ...(mark.from !== undefined ? [from + mark.from] : [])], voices: [voice], ...(mark.from !== undefined && { from: from + mark.from }) });
    notes.forEach((n, i) => {
      const before = notes[i - 1];
      if (n && (voice === slow || alone(bars[i].bar))) shorter.foreignMarks(ex.moving < 0 ? against : { ...against }, n, bars[i].bar === last - 1).forEach((m) => add(m, i));
      if (!n || !before || !counts(bars[i - 1].bar, bars[i].bar)) return;
      const leap = leapMark(before, n);
      if (leap) add({ ...leap, from: i - 1 }, i);
      if (species1.isRaisedLeadingNote(against, before) && n.midi !== before.midi + 1 && n.midi !== before.midi) add({ id: 'leadingNoteUp', level: voice === slow || ex.trio === 1 ? 'mistake' : 'weak', from: i - 1 }, i);
      if (voice === fast && n.midi === before.midi && (ex.trio === 2 || ex.trio === 3 || (ex.trio === 4 && bars[i].at))) add({ id: 'repeated2', from: i - 1 }, i);
    });
    if (voice === slow) shapeMarks(notes).forEach((m) => found.push({ ...m, bar: m.bar === null ? null : from + m.bar, bars: m.bars?.map((b) => from + b), voices: [voice], places: m.bar === null ? [] : [from + m.bar] }));
    return found;
  }
}
const lower = (a, b) => (a.midi <= b.midi ? a : b);
const isEmpty = (line, ex, bar) => !ex.own.every((voice) => line[ex.starts[voice] + bar]);
const starts = (ex, a, b) => !a || !b || lower(a, b).step % 7 === ex.home.step % 7;
const atHome = (ex, id, bar) => {
  const places = ex.own.map((voice) => (bar ? ex.starts[voice] + ex.tracks[voice].length - 1 : ex.starts[voice]));
  return { id, level: 'mistake', bar: places[1], places, voices: [0, 1], n: ex.home };
};
// Against a cantus firmus your line has the half step below the home note, or the step above it, because the cantus has the other one.
// Here either voice may have either of them.
function isRightClose(ex, long, mine, m) {
  if (!/^close(Above|Below)2?$/.test(m.id)) return false;
  const pair = [long.at(-2), mine.at(-2)], iv = pair.every(Boolean) && interval(lower(...pair), pair.find((n) => n !== lower(...pair)) ?? pair[0]);
  const degree = (n) => (n.step - ex.home.step + 70) % 7;
  return Boolean(iv) && [1, 6].every((d) => pair.some((n) => degree(n) === d)) && ((iv.simple === 6 && iv.quality === 'M') || (iv.simple === 3 && iv.quality === 'm'));
}

// ------------------------------------------------------- while you write

const sizes = (ex, i) => (ex.trio === 5 && ex.slots[i].voice === ex.moving ? [...new Set([ex.size ?? 4, 4, 2])] : [ex.size]);
export const putIn = (ex, line, i, n, size) => (ex.trio === 5 ? three5.putIn(ex, line, i, n, size) : { ex, line: line.map((old, k) => (k === i ? n : old)), place: i });

// The mistakes in the bars around this one, by name. A note is wrong when it brings a new one, in its own voice or in another.
const nameOf = (ex) => (m) => [m.id, ex.slots[m.bar]?.voice, ex.slots[m.bar]?.bar, ex.slots[m.bar]?.at, m.voices].join();
function mistakesAround(ex, line, bar) {
  return marksIn(ex, line, Math.max(0, bar - 3), Math.min(ex.cantus.length, bar + 3)).filter((m) => m.level === 'mistake');
}
// The empty places that come next, in every voice: the rest of this bar and the first beat of the next one, in the order of time.
function comesNext(ex, line, { bar }) {
  const last = ex.ended ? ex.cantus.length : ex.cantus.length - 1;
  return ex.slots.flatMap((s, i) => (!line[i] && !s.rest && s.bar < last && (s.bar === bar || (s.bar === bar + 1 && !s.at)) ? [[s.bar + s.at, s.voice === ex.moving, i]] : []))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , i]) => i);
}
const TRIES = 2000; // so many notes it tries. Then the note may stay
function goesOn(ex, line, here) {
  let tries = 0;
  const fill = (ex, line) => {
    const [i] = comesNext(ex, line, here);
    if (i === undefined) return true;
    const { voice, bar } = ex.slots[i], before = line[i - 1] && ex.slots[i - 1]?.voice === voice ? line[i - 1] : null;
    const known = new Set(mistakesAround(ex, line, bar).map(nameOf(ex)));
    const near = before ? [...candidates(ex, i)].sort((a, b) => Math.abs(a.midi - before.midi) - Math.abs(b.midi - before.midi)) : candidates(ex, i);
    for (const size of sizes(ex, i)) for (const n of near) {
      if (tries++ > TRIES) return true;
      const next = putIn({ ...ex, size }, line, i, n);
      if (!mistakesAround(next.ex, next.line, bar).some((m) => !known.has(nameOf(next.ex)(m))) && fill(next.ex, next.line)) return true;
    }
    return false;
  };
  return fill(ex, line);
}

// May this note stand here? It is right with what is there now, and the places that come next still have a note.
// There is no way to the end to look for: you decide when that comes.
const verdicts = new WeakMap(); // the screen asks the same more than once
export function judge(ex, line, i, n) {
  if (!verdicts.has(ex.slots)) verdicts.set(ex.slots, new Map());
  const known = verdicts.get(ex.slots), key = [i, n.name, ex.size, ...line.map((o) => o && [o.name, o.again ? 'again' : o.held ? 'held' : ''].join(''))].join();
  if (!known.has(key)) known.set(key, judged(ex, line, i, n));
  return known.get(key);
}
function judged(ex, line, i, n) {
  const open = judgedIn(ex, line, i, n), slot = ex.slots[i];
  if (open.allowed || ex.ended || written(ex, line) > slot.bar + 1) return open;
  for (const { ex: end, line: notes, back } of endings(ex, line, slot.at ? [slot.bar + 2] : [slot.bar + 1, slot.bar + 2])) {
    const there = back.indexOf(i), verdict = there < 0 ? open : judgedIn({ ...end, size: ex.size }, notes, there, n);
    if (verdict.allowed) return { allowed: true, reasons: [], weak: [{ id: 'freeClose', level: 'weak', bar: i, places: [i], voices: [slot.voice] }, ...verdict.weak.map((m) => moved(back, m))] };
  }
  return open;
}
function judgedIn(ex, line, i, n) {
  const { ex: now, line: notes, place } = putIn(ex, line, i, n), here = now.slots[place];
  const without = putIn(ex, line, i, null), known = new Set(mistakesAround(without.ex, without.line, here.bar).map(nameOf(without.ex)));
  const reasons = mistakesAround(now, notes, here.bar).filter((m) => m.bar === place || m.places?.includes(place) || !known.has(nameOf(now)(m)));
  if (!reasons.length && !goesOn(now, notes, here)) reasons.push({ id: 'freeStuck', level: 'mistake', bar: place, places: [place] });
  return { allowed: !reasons.length, reasons, weak: checked(now, notes).weak.filter((m) => isAbout(m, place)) };
}
export const openAt = (ex, line, i) => candidates(ex, i).filter((n) => judge(ex, line, i, n).allowed);
export const openNotes = undefined;

export const isHeld = (ex, line, i) => (ex.trio > 3 || (ex.trio === 2 && ex.names.length > 2)) && three.isHeld(ex, line, i);
export const isPassing = (ex, bar, chord, at) => (ex.names.length === 2 ? at > 0 && interval(...chord).kind === 'dissonant' : rulesOf(ex).isPassing?.(ex, bar, chord, at));
