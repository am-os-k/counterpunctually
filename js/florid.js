// The rules of fifth species: all the others together, in a rhythm of your own.
//
// The line comes with ex.slots, which change with the line (see rhythm.js). ex.size is the length, in eighth notes,
// of the note you are about to write. The rules look at whole notes, with everything that is held over:
// { n, start, end }, counted in eighth notes from the beginning. In a mark, "bar" and "from" are places in
// the line, as everywhere. The words are in content/en/species2.json to species5.json.

import { note, interval, accidental, contradicts } from './music.js';
import { leapMark, shapeMarks, sortMarks, ok, rangeFor, isAbout } from './melody.js';
import { motion, sameWay, perfectAgain, isRaisedLeadingNote } from './species1.js';
import { bothWays, withSwap } from './swap.js';
import { candidates, foreignMarks, heldClose, closeCanBeHeld } from './shorter.js';
import { CELLS, cellOf, sizeOf, cellsIn, slotsFrom, plainRhythm, tiesOf, rowOf, placesOf, comesIn, put, sizeFor } from './rhythm.js';

const HALF = 4, QUARTER = 2, EIGHTH = 1;

// "enters": when the line comes in, if not after a half rest: 2 is after a quarter rest.
export function makeExercise(data) {
  const cantus = data.cantus.map(note), answer = data.answer?.map((n) => n && note(n)) ?? null;
  const ex = { signature: 0, ...data, cantus, answer, slots: slotsFrom(data.rhythm ?? plainRhythm(cantus.length), data.enters ?? data.start), size: HALF, above: data.position === 'above', range: rangeFor(data, cantus, answer?.filter(Boolean)) };
  return data.swap ? withSwap(ex) : ex;
}

const barAt = (cell) => Math.floor(cell / CELLS);
const place = (r) => r.start % CELLS;
const size = (r) => r.end - r.start;
const over = (ex, cell, n) => interval(ex.cantus[barAt(cell)], n);
const endOf = (ex) => (ex.cantus.length - 1) * CELLS; // where the last bar begins
const isLast = (ex, r) => !ex.part && r.start === endOf(ex);
const closingBar = (ex) => endOf(ex) - CELLS;
export const barLineIn = (r) => { const line = (barAt(r.start) + 1) * CELLS; return line < r.end ? line : null; };

// Whole notes instead of written pieces. A gap in the line gives a new beginning: see "joined".
// A note right after a written rest says so, and so does one right before it: { rested, rests }.
export function notesOf(slots, line) {
  const notes = [];
  const ties = tiesOf(slots, line);
  let silent = null; // until when the last rest lasts
  slots.forEach((slot, i) => {
    const start = cellOf(slot), end = start + sizeOf(slot);
    if (slot.rest) {
      if (notes.at(-1)?.end === start) notes.at(-1).rests = true;
      silent = end;
    }
    if (!line[i]) return;
    if (ties[i]) notes.at(-1).end = end;
    else notes.push({ n: line[i], start, end, ...(silent === start && { rested: true }) });
  });
  return notes;
}

// ------------------------------------------------------- the rules, note by note

// Everything that can be said about note k once it is there, looking back at no more than three notes.
// Here "bar" and "from" still are times: check() turns them into places.
// With voices that can be swapped, both versions have to be right: see swap.js.
export function marksAt(ex, notes, k) {
  const here = marksOneWay(ex, notes, k);
  if (!ex.swapped) return here;
  return bothWays(here, marksOneWay(ex.swapped, notes.map((r) => ({ ...r, n: ex.move(r.n) })), k), notes.slice(Math.max(0, k - 3), k).map((r) => r.n));
}

function marksOneWay(ex, notes, k) {
  const marks = [];
  const r = notes[k];
  const joined = (i) => (notes[i] && notes[i].end === notes[i + 1].start ? notes[i] : null);
  const p = k > 0 ? joined(k - 1) : null, q = p && k > 1 ? joined(k - 2) : null, o = q && k > 2 ? joined(k - 3) : null;
  const add = (id, level, more = {}) => marks.push({ id, level, bar: r.start, ...more });
  const iv = over(ex, r.start, r.n);

  marks.push(...foreignMarks(ex, r.n, barAt(r.start) === ex.cantus.length - 2 && !ex.part).map((m) => ({ ...m, bar: r.start, interval: iv })));
  if (iv.number > 10) add('farApart', 'weak', { interval: iv });
  if (ex.above ? r.n.midi < ex.cantus[barAt(r.start)].midi : r.n.midi > ex.cantus[barAt(r.start)].midi) add(!ex.part && barAt(r.start) >= ex.cantus.length - 2 ? 'crossingClose' : 'crossing', 'weak');

  const first = !ex.part && k === 0 && (r.start <= HALF || r.rested);
  if (first && (iv.kind !== 'perfect' || (iv.simple === 5 && r.n.midi < ex.cantus[0].midi))) add(ex.above ? 'startAbove' : 'startBelow', 'mistake', { interval: iv });
  if (isLast(ex, r)) {
    if (iv.simple !== 1) add('ending', 'mistake', { interval: iv });
  } else if (place(r) === 0 && !first) {
    if (iv.kind === 'dissonant') add('notHeld', 'mistake', { interval: iv });
    else if (iv.number === 1) add('firstUnison', 'mistake', { interval: iv });
  }
  if (!ex.part) closeMarks(ex, r, add);
  if (!isLast(ex, r)) rhythmMarks({ r, p, q }, add);
  heldMarks(ex, { r, p, q }, add);
  // A cross relation with the cantus: see crossMarks in species1.js.
  const cantusBefore = ex.cantus[barAt(r.start) - 1], cantusAfter = ex.cantus[barAt(r.end)];
  if (place(r) === 0 && contradicts(cantusBefore, r.n)) add('crossRelation', 'mistake', { from: r.start - 1, own: [r.start], first: cantusBefore, then: r.n });
  if (r.end % CELLS === 0 && contradicts(r.n, cantusAfter)) add('crossRelation', 'mistake', { bar: r.end, from: r.end - 1, own: [r.end - 1], first: r.n, then: cantusAfter });
  if (p) moveMarks(ex, { r, p, q }, add, marks);
  if (p) dissonanceMarks(ex, { r, p, q, o }, add);
  if (!first) restMarks(ex, r, add);
  return marks;
}

function closeMarks(ex, r, add) {
  const line = closingBar(ex);
  if (r.start <= line && r.end > line && closeCanBeHeld(ex) && !(r.start < line && heldClose(ex, ex.cantus.at(-2), r.n))) {
    add(ex.above ? 'closeHeldAbove' : 'closeHeldBelow', 'mistake', { bar: line, interval: over(ex, line, r.n) });
  }
  if (r.end === endOf(ex)) {
    const iv = over(ex, r.end - 1, r.n), onTop = r.n.midi >= ex.cantus.at(-2).midi;
    if (!(onTop ? iv.simple === 6 && iv.quality === 'M' : iv.simple === 3 && iv.quality === 'm')) add(ex.above ? 'closeAbove2' : 'closeBelow2', 'mistake', { bar: Math.max(r.start, line), interval: iv });
  } else if (isRaisedLeadingNote(ex, r.n)) add('earlyLeadingNote', 'weak');
}

// Remarks on the lengths. Every note at that place would get them, so they say nothing about which note to choose.
export const ABOUT_LENGTHS = ['eighthsPlace', 'eighthAlone', 'weakHeld', 'wholeInside', 'limping', 'restInside', 'restLong', 'restEighth', 'noTies', 'oneSpecies'];

export function rhythmMarks({ r, p, q }, add) {
  // Two eighth notes, on the second or fourth quarter (Fux, p. 76).
  if (size(r) === EIGHTH && place(r) % 2 === 0 && place(r) % HALF < QUARTER) add('eighthsPlace', 'mistake');
  // They come in twos (Bellermann, p. 185). One alone has a longer note beside it. Fux writes one after a dotted quarter (p. 176).
  const alone = p && ((size(r) === EIGHTH && place(r) % 2 === 1 && size(p) !== EIGHTH && !(size(p) === 3 && place(p) % HALF === 0)) || (size(p) === EIGHTH && place(p) % 2 === 0 && size(r) !== EIGHTH));
  if (alone) add('eighthAlone', 'weak', { from: p.end - 1, bars: [p.start, r.start] });
  // A note that begins on a weak quarter, or after it, and is held into a stronger one (Bellermann, p. 184; Schenker I, p. 415).
  const stronger = place(r) % 2 ? QUARTER : HALF;
  if (!alone && place(r) % HALF && Math.ceil((r.start + 1) / stronger) * stronger < r.end) add('weakHeld', 'weak');
  // What follows is not in Fux's rules, but in his advice or in that of later teachers.
  if (place(r) === 0 && size(r) >= CELLS) add('wholeInside', 'weak');
  if (q && p && place(r) === HALF && size(r) === HALF && size(p) === QUARTER && place(q) === 0 && size(q) === QUARTER) add('limping', 'weak', { from: q.start, bars: [q.start, p.start, r.start] });
}

// A note that lies across a bar line.
function heldMarks(ex, { r, p, q }, add) {
  const line = barLineIn(r);
  if (line !== null) {
    const before = over(ex, line - 1, r.n), now = over(ex, line, r.n);
    if (before.kind === 'dissonant') add('unprepared', 'mistake', { bar: line, from: r.start, interval: before });
    if (now.kind === 'dissonant' && seventhBelow(ex, line, r.n)) add('seventhBelow', 'mistake', { bar: line, interval: now });
    if (now.kind === 'dissonant' && r.end > line + HALF) add('resolution', 'mistake', { bar: line, interval: now });
  }
  // The dissonance steps down to a consonance: at once, or after one other note or two eighths, in the middle of the bar.
  const from = [p, q].find((x) => x && barLineIn(x) !== null && barAt(x.end - 1) === barAt(r.start) && over(ex, x.end - 1, x.n).kind === 'dissonant');
  if (!from || over(ex, from.end - 1, from.n).kind !== 'dissonant' || seventhBelow(ex, from.end - 1, from.n)) return;
  const now = over(ex, from.end - 1, from.n), after = over(ex, r.start, r.n);
  const resolves = (x) => from.n.step - x.n.step === 1 && over(ex, x.start, x.n).kind !== 'dissonant';
  const where = { from: from.end - 1, interval: now, bars: [from.start, from.end - 1, r.start] };
  if (from === p) {
    const waits = place(r) === QUARTER && r.end <= r.start + QUARTER; // the resolution can still come
    if (!resolves(r) && !waits) add('resolution', 'mistake', where);
    if (resolves(r) && over(ex, from.start, from.n).simple === 1 && after.simple === 1) add('heldParallel', 'mistake', { ...where, interval: after });
  } else if (!resolves(p) && size(p) === QUARTER && !resolves(r)) add('resolution', 'mistake', where);
  else if (!resolves(p) && size(p) === EIGHTH) add('resolution', 'mistake', where);
}
const seventhBelow = (ex, cell, n) => over(ex, cell, n).simple === 7 && n.midi < ex.cantus[barAt(cell)].midi;

// From one note to the next.
function moveMarks(ex, { r, p, q }, add, marks) {
  const where = { from: p.end - 1 };
  if (r.n.midi === p.n.midi) {
    // Played again: only the resolution of a held dissonance, when it came early (Bellermann, p. 185).
    const early = place(r) === HALF && size(p) === QUARTER && q && barLineIn(q) !== null && over(ex, q.end - 1, q.n).kind === 'dissonant' && q.n.step - p.n.step === 1;
    if (!early) add('repeated2', 'mistake', where);
    return;
  }
  if (place(r) === 0) {
    const under = [ex.cantus[barAt(p.end - 1)], ex.cantus[barAt(r.start)]];
    const before = over(ex, p.end - 1, p.n), after = over(ex, r.start, r.n), how = motion(...under, p.n, r.n);
    const together = sameWay(how);
    if (after.kind === 'perfect' && together) add(perfectAgain(before, after) ? 'parallelPerfect' : 'hiddenPerfect', 'mistake', { ...where, interval: after });
    if (how === 'contrary' && after.simple === 1 && after.number < before.number && Math.abs(r.n.step - p.n.step) > 1) add('leapIntoOctave', 'mistake', { ...where, interval: after });
    // From one first beat to the next, or from the third quarter: a small note between them hides nothing.
    if (q && barAt(q.start) === barAt(p.start) && Math.abs(p.n.step - q.n.step) < 3) {
      const first = over(ex, q.start, q.n), over2 = motion(...under, q.n, r.n);
      const same = first.kind === 'perfect' && first.simple === after.simple && sameWay(over2);
      if (same && place(q) === 0 && size(p) === HALF) add('parallelBeats', 'mistake', { from: q.start, bars: [q.start, p.start, r.start], interval: after });
      if (same && place(q) === HALF && Math.abs(r.n.step - p.n.step) < 3) add('parallelNear', 'weak', { from: q.start, bars: [q.start, p.start, r.start], interval: after });
    }
  }
  const leap = leapMark(p.n, r.n);
  if (leap) marks.push({ ...leap, ...(leap.id === 'sixthDown' && { id: 'sixthDown2', level: 'weak' }), bar: r.start, ...where });
  else if (Math.abs(r.n.step - p.n.step) > 1 && (size(p) === EIGHTH || size(r) === EIGHTH)) add('eighthsLeap', 'weak', where);
  if (isRaisedLeadingNote(ex, p.n) && r.n.midi !== p.n.midi + 1 && barAt(p.start) !== ex.cantus.length - 2) add('leadingNoteUp', 'weak', where);
  if (accidental(ex.signature, p.n) === -1 && r.n.midi > p.n.midi) add('flatDown', 'weak', where);
}

// A dissonance away from the first beat fills the space of a third. Fux's cambiata is the exception, and so is
// the second of two eighth notes, which may touch the note beside it and come back. A quarter note on the second
// or fourth quarter may do that too: Fux does it once himself (below the melody in G, bar 7).
function dissonanceMarks(ex, { r, p, q, o }, add) {
  if (o && isCambiata(ex, o, q, p) && r.n.step - p.n.step !== 1) add('cambiataTurn', 'mistake', { from: p.start, bars: [q.start, p.start, r.start] });
  const iv = over(ex, p.start, p.n);
  if (!q || place(p) === 0 || iv.kind !== 'dissonant' || barLineIn(p) !== null || isCambiata(ex, q, p, r)) return;
  const mark = (id) => add(id, 'mistake', { bar: p.start, from: q.end - 1, bars: [q.end - 1, p.start, r.start], interval: iv });
  const into = p.n.step - q.n.step, out = r.n.step - p.n.step;
  if (Math.abs(into) !== 1 || Math.abs(out) !== 1) mark('dissonanceLeap');
  else if (into !== out && size(p) === EIGHTH && p.start % 2 === 1) return;
  else if (into !== out) size(p) === QUARTER && place(p) % HALF !== 0 ? add('neighbour', 'weak', { bar: p.start, interval: iv }) : mark('dissonanceBack');
  else if (place(r) !== 0 && over(ex, r.start, r.n).kind === 'dissonant') mark('dissonanceRow');
}
const isCambiata = (ex, a, b, c) => size(b) === QUARTER && place(c) === HALF && a.end === b.start && b.end === c.start
  && b.n.step - a.n.step === -1 && c.n.step - b.n.step === -2
  && over(ex, b.start, b.n).kind === 'dissonant' && over(ex, c.start, c.n).kind !== 'dissonant';

// A dissonance needs a note on both sides, so it can't stand beside a rest. On the first beat there is a mark for it already.
function restMarks(ex, r, add) {
  const before = over(ex, r.start, r.n), after = over(ex, r.end - 1, r.n);
  if (r.rested && place(r) && before.kind === 'dissonant') add('restDissonance', 'mistake', { from: r.start - 1, interval: before });
  else if (r.rests && after.kind === 'dissonant') add('restDissonance', 'mistake', { bar: r.end, from: r.end - 1, own: [r.end - 1], interval: after });
}

// ------------------------------------------------------- the line as a whole

// The rests themselves, for each number of voices. Fux lets a line come in after half a bar (pp. 59-60). Inside his lines in
// fifth species there are none. end: where the last bar begins.
export function silences({ slots, part }, notes, end) {
  const marks = [], rests = slots.filter((s) => s.rest).map((s) => ({ start: cellOf(s), end: cellOf(s) + sizeOf(s) }));
  const add = (id, level, { start }) => marks.push({ id, level, bar: start });
  const opening = rests.filter((r) => !(notes[0]?.start < r.start));
  const late = opening.find((r) => r.end > HALF);
  if (late) add('restLong', 'weak', late);
  for (const r of rests.slice(opening.length)) if (!rests.some((x) => x.end === r.start)) add('restInside', 'weak', r);
  // His eighth notes come in twos. Beside an eighth rest one of them stands alone.
  for (const r of rests) if (r.end - r.start === EIGHTH && notes.some((x) => size(x) === EIGHTH && (x.start === r.end || x.end === r.start))) add('restEighth', 'weak', r);
  const last = rests.at(-1);
  if (last?.end === end && !part) add('restClose', 'mistake', last);
  return marks;
}

// The shape of the line. A gap in it counts as a note that is missing.
function lineMarks(notes, full) {
  const row = notes.flatMap((r, i) => (i && notes[i - 1].end < r.start ? [null, r] : [r]));
  if (!full) row.unshift(null), row.push(null);
  return shapeMarks(row.map((r) => r?.n ?? null)).map((m) => ({ ...m, bar: m.bar === null ? null : row[m.bar].start, ...(m.bars && { bars: m.bars.map((i) => row[i].start) }) }));
}

function wholeMarks(ex, notes) {
  const marks = [];
  if (!ex.part && !notes.some((r) => barLineIn(r) !== null && r.end <= closingBar(ex))) marks.push({ id: 'noTies', level: 'weak', bar: null });
  return [...marks, ...balanceMarks(notes)];
}

export function balanceMarks(notes) {
  const marks = [];
  // No species should take over: at most three free half notes, and three bars of quarters (Albrechtsberger, Schenker).
  let halves = 0, quarters = 0;
  for (const r of notes) {
    halves = size(r) === HALF && place(r) % HALF === 0 ? halves + 1 : 0;
    quarters = size(r) <= QUARTER ? quarters + size(r) : 0;
    if (halves === 4 || (quarters > 3 * CELLS && quarters - size(r) <= 3 * CELLS)) marks.push({ id: 'oneSpecies', level: 'weak', bar: r.start });
  }
  return marks;
}

// ------------------------------------------------------------ public parts

export function check(ex, line) {
  const { slots } = ex;
  const notes = notesOf(slots, line);
  const marks = notes.flatMap((_, k) => marksAt(ex, notes, k));
  // When the voices stay crossed or far apart for a while, once is enough.
  for (const id of ['crossing', 'crossingClose', 'farApart', 'swapWide']) {
    const times = new Set(marks.filter((m) => m.id === id).map((m) => m.bar));
    const before = (cell) => notes[notes.findIndex((r) => r.start === cell) - 1]?.start;
    for (let k = marks.length - 1; k >= 0; k--) if (marks[k].id === id && times.has(before(marks[k].bar))) marks.splice(k, 1);
  }
  const full = line.every((n, i) => n || slots[i].rest);
  marks.push(...silences(ex, notes, endOf(ex)), ...lineMarks(notes, full));
  if (full) marks.push(...wholeMarks(ex, notes));
  const find = (cell) => slots.findIndex((s) => cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s));
  return sortMarks(marks.map((m) => ({ ...m, ...(m.bar !== null && { bar: find(m.bar) }), ...(m.from !== undefined && { from: find(m.from) }), ...(m.bars && { bars: m.bars.map(find) }), ...(m.own && { own: m.own.map(find) }) })), full);
}

// Can the line still be finished after these notes? It looks for one way, with plain rhythms.
const memory = new WeakMap(); // what was worked out before, for each cantus
function canFinish(ex, notes) {
  if (!memory.has(ex.cantus)) memory.set(ex.cantus, { all: candidates(ex), known: new Map() });
  const { all, known } = memory.get(ex.cantus);
  const end = endOf(ex);
  const good = (list) => ok(marksAt(ex, list, list.length - 1));
  const goOn = (list) => {
    const last = list.at(-1);
    if (last.start === end) return true;
    const key = list.slice(-3).map((r) => r.n.name + r.start).join() + last.end;
    if (!known.has(key)) known.set(key, search(list, last));
    return known.get(key);
  };
  const search = (list, last) => {
    const near = [...all].sort((a, b) => Math.abs(a.midi - last.n.midi) - Math.abs(b.midi - last.n.midi));
    return waysOn(ex, list).some(({ held, length }) => {
      if (held) return good(held) && goOn(held);
      return near.some((n) => {
        if (n.midi === last.n.midi && last.start % HALF !== QUARTER) return false; // that would only be a longer note
        const next = [...list, { n, start: last.end, end: last.end + length }];
        return good(next) && goOn(next);
      });
    });
  };
  return goOn(notes);
}

// How the line can go on in time: hold the last note over the bar line, or a new note of this length.
// With "all" also the lengths that are not needed to find a way out. tools/find-answer.mjs uses them.
export function waysOn(ex, list, all = false) {
  const last = list.at(-1), now = last.end;
  if (now === endOf(ex)) return [{ length: CELLS }];
  if (now % 2) return [{ length: EIGHTH }];
  if (now % HALF) return size(last) === EIGHTH ? [{ length: EIGHTH }, { length: QUARTER }] : [{ length: QUARTER }, ...(all ? [{ length: EIGHTH }] : [])];
  const holds = now % CELLS === 0 && last.start === now - HALF ? [HALF, ...(all ? [QUARTER] : [])] : [];
  return [...holds.map((more) => ({ held: [...list.slice(0, -1), { ...last, end: now + more }] })), { length: HALF }, { length: QUARTER }];
}

// May this note, or a rest, stand here, and if not, why? A new note gets the length ex.size, a note that is there keeps its own.
export function judge(ex, line, i, n) {
  const cell = cellOf(ex.slots[i]);
  const { ex: now, line: written, place: here } = putIn(ex, line, i, n);
  const { mistakes, weak } = check(now, written);
  const near = (m) => isAbout(m, here);
  const reasons = mistakes.filter(near);
  const notes = notesOf(now.slots, written);
  const own = notes.findIndex((r) => r.start <= cell && cell < r.end);
  if (!reasons.length && own >= 0 && own === notes.length - 1 && !notes[own].rests && notes[own].start < endOf(ex) && !canFinish(ex, notes)) reasons.push({ id: 'deadEnd', level: 'mistake', bar: here });
  return { allowed: !reasons.length, reasons, weak: weak.filter(near) };
}

// The notes that may stand in this place.
export const openAt = (ex, line, i) => candidates(ex).filter((n) => judge(ex, line, i, n).allowed);

// ------------------------------------- the line as it is stored, and writing in it

// trio5.js and imitation.js have the same functions, for more voices.
export const cellsOf = (ex) => cellsIn(ex.cantus.length);
export const toRow = (ex, line) => rowOf(ex.slots, line, ex.cantus.length);
export const fromRow = (ex, row) => placesOf(row, cellOf(ex.slots[0]));
export const waits = (ex, row) => comesIn(row, cellOf(ex.slots[0]));
export const withPlaces = (ex, slots) => ({ ...ex, slots });

// Puts a note, a rest or null in place i of the line, and works out the places again. "place" is where it now stands.
export function putIn(ex, line, i, n, length = sizeFor(ex, line, i, n)) {
  const cell = cellOf(ex.slots[i]), next = fromRow(ex, put(toRow(ex, line), cell, length, n));
  return { ex: withPlaces(ex, next.slots), line: next.line, place: next.slots.findIndex((s) => cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s)) };
}

export { candidates };
