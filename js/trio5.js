// The rules of fifth species in three voices: one voice in a rhythm of your own against two in whole notes.
//
// They are the rules of the other species together. How the voices come from bar to bar is first species, the passing
// notes and the cambiata are third, the held notes fourth, and what is said about the rhythm comes from florid.js.
//
// The places of your notes change with the line: see withPlaces in trio.js. ex.size is the length, in eighth notes, of the
// note you are about to write. The rules look at whole notes, with everything that is held over: { n, start, end }, counted
// in eighth notes. The words are in content/en/trio5.json, and many in the files of the other species.

import { interval } from './music.js';
import { motion, sameWay, perfectAgain, isRaisedLeadingNote } from './species1.js';
import { sortMarks, isAbout } from './melody.js';
import { isSixthRaised } from './shorter.js';
import { CELLS, cellOf, sizeOf, rowOf, placesOf, comesIn, put, sizeFor } from './rhythm.js';
import { notesOf, barLineIn, rhythmMarks, balanceMarks, silences, waysOn } from './florid.js';
import { withPlaces, placeOf, chordAt, chordKind, bassOf, leapMarks, inOrder, candidates, fine, isHeld, leadsHome, FOUR } from './trio.js';
import { barMarks, moveMarks, lineMarks, isKind, isClash, onlyFourth, LOWEST, others } from './chords.js';

export { candidates, isHeld };

const HALF = 4, QUARTER = 2, EIGHTH = 1;
const lastBar = (ex) => ex.cantus.length - 1;
const endOf = (ex) => lastBar(ex) * CELLS; // where the last bar begins
const barAt = (cell) => Math.floor(cell / CELLS);
const place = (r) => r.start % CELLS;
const size = (r) => r.end - r.start;
const inClosingBar = (ex, cell) => !ex.part && barAt(cell) === lastBar(ex) - 1;

// The dissonances that the moving voice makes with the other two.
// The same chords come back many times, so the outcome is remembered.
const heardBefore = new WeakMap(); // for each cantus
function clashes(ex, chord, bar, at) {
  if (!heardBefore.has(ex.cantus)) heardBefore.set(ex.cantus, new Map());
  const known = heardBefore.get(ex.cantus), key = `${ex.moving} ${bar} ${at} ${chord.map((n) => n?.name).join()}`;
  if (!known.has(key)) known.set(key, findClashes(ex, chord, bar, at));
  return known.get(key);
}
function findClashes(ex, chord, bar, at) {
  // At the close the leading note may be the lowest: then a diminished fifth stands above it.
  const closeFifth = bar === lastBar(ex) - 1 && at >= 0.5 && ex.moving === LOWEST(ex) && chord[ex.moving] && leadsHome(ex, chord[ex.moving]);
  return barMarks(ex, bar, chord, at).filter((m) => isClash(m) && m.voices.includes(ex.moving) && !(closeFifth && m.interval.simple === 5 && m.interval.quality === 'd'));
}
export const isPassing = (ex, bar, chord, at) => at > 0 && bar < lastBar(ex) && clashes(ex, chord, bar, at).length > 0;
export const isSuspended = (ex, bar, chord) => clashes(ex, chord, bar, 0).length > 0;

// "piece" is what is written: { notes, whole }. whole[voice] are the notes of a voice in whole notes, given or your own.
// Fux sometimes gives one of them two halves in a bar: see tracksOf in trio.js.
const sounding = (ex, whole, v, cell) => whole[v][ex.divided?.[ex.names[v]] ? ex.tracks[v].findLastIndex((s) => cellOf(s) <= cell) : barAt(cell)];
const chordWith = (ex, whole, cell, n) => whole.map((_, v) => (v === ex.moving ? n : sounding(ex, whole, v, cell)));
const clashAt = (ex, whole, cell, n) => clashes(ex, chordWith(ex, whole, cell, n), barAt(cell), (cell % CELLS) / CELLS);

// ------------------------------------------------------- the rules, note by note

// What is wrong with a bar as a whole: its first chord, and how the voices came there.
// before and now are the notes of the moving voice on both sides of the bar line, or null.
function barLevel(ex, whole, bar, before, now) {
  const start = bar === 0 && !now ? null : now?.start ?? bar * CELLS;
  const cell = bar === 0 && start ? start : bar * CELLS; // the voice may come in after a rest
  const chord = chordWith(ex, whole, cell, now?.n ?? null);
  const marks = barMarks(ex, bar, chord, (cell % CELLS) / CELLS).filter((m) => {
    if (isKind(m, 'Bare', 'NoThird', 'Thin', 'Close')) return false; // see closeLevel and wholeMarks
    // Whether a dissonance of the moving voice is right depends on the notes around it. In the first and last chord it never is.
    if (isClash(m) && m.voices.includes(ex.moving)) return (!ex.part && [0, lastBar(ex)].includes(bar)) || !now;
    return true;
  });
  if (!bar) return marks;
  const from = chordWith(ex, whole, bar * CELLS - 1, before?.n ?? null);
  return [...marks, ...moveMarks(ex, bar, from, chord).map((m) => {
    // The raised note may turn back before the close.
    const early = m.id === 'leadingNoteUp' && m.voices[0] === ex.moving && bar !== lastBar(ex);
    return early ? { ...m, level: 'weak' } : m;
  })];
}

// The last chord before the end: one voice steps up to the home note and one down.
const closeLevel = (ex, whole, r) => barMarks(ex, lastBar(ex) - 1, chordWith(ex, whole, r.end - 1, r.n), (r.end - 1) % CELLS / CELLS)
  .filter((m) => isKind(m, 'Close') || (isClash(m) && clashAt(ex, whole, r.end - 1, r.n).some((c) => c.id === m.id)));

// Everything that can be said about note k once it is there, looking back at no more than three notes.
// "bar", "from" and "places" are times here: check() turns them into places.
function noteLevel(ex, { notes, whole }, k) {
  const marks = [], v = ex.moving;
  const r = notes[k];
  const joined = (i) => (notes[i] && notes[i].end === notes[i + 1].start ? notes[i] : null);
  const p = k > 0 ? joined(k - 1) : null, q = p && k > 1 ? joined(k - 2) : null, o = q && k > 2 ? joined(k - 3) : null;
  const add = (id, level, times, more = {}) => marks.push({ id, level, bar: times[0], ...(times.length > 1 && { from: times.at(-1) }), places: times, voices: [v], ...more });
  const about = (m) => ({ interval: m.interval, voices: m.voices });
  const isLast = !ex.part && r.start === endOf(ex);
  const clash = (x, cell = x.start) => clashAt(ex, whole, cell, x.n);

  // The note by itself, inside a bar. The first note of a bar has its marks in barLevel.
  if (place(r) && !(k === 0 && r.start < CELLS)) {
    const chord = chordWith(ex, whole, r.start, r.n);
    marks.push(...barMarks(ex, barAt(r.start), chord, place(r) / CELLS).filter((m) => m.voices.includes(v)
      && !isClash(m) && !isKind(m, 'Unison', 'Crossing', 'Apart', 'Start', 'Bare', 'NoThird', 'Thin', 'Close')
      // On the way up to the leading note of Aeolian the note before it is raised as well.
      && !(m.id.startsWith('foreignNote') && inClosingBar(ex, r.start) && isSixthRaised(ex, chord[m.voices[0]]))).map((m) => ({ ...m, bar: r.start, places: [r.start] })));
  }
  if (!isLast) rhythmMarks({ r, p, q }, (id, level, { bars = [r.start], from } = {}) => add(id, level, from === undefined ? bars : [r.start, ...bars.filter((b) => b !== r.start && b !== from), from]));
  // Fux leaps to the first of two eighth notes, a third down, but goes on from them by step.
  if (p && Math.abs(r.n.step - p.n.step) > 1 && size(p) === EIGHTH) add('trio5Eighths', 'weak', [r.start, p.end - 1]);

  // A dissonance on the first beat has to be held over.
  if (place(r) === 0 && !isLast && (r.start || ex.part) && clash(r).length && p) add('notHeld4', 'mistake', [r.start, p.end - 1], about(clash(r)[0]));

  // ---------------- held over the bar line
  const line = barLineIn(r);
  if (line !== null) {
    const now = clash(r, line), early = clash(r, line - 1);
    if (early.length) {
      // The fourth that prepares itself: it comes by step while the lowest voice stays (Fux, p. 106; Bellermann, p. 220).
      const [low, next] = [line - 1, line].map((cell) => bassOf(chordWith(ex, whole, cell, r.n)));
      if (!(onlyFourth(early) && p && Math.abs(r.n.step - p.n.step) === 1 && low !== r.n && low?.midi === next?.midi)) add('unprepared4', 'mistake', [line - 1, line], { ...about(early[0]), from: line - 1 });
    }
    const seventh = seventhBelow(ex, whole, line, r.n);
    if (seventh) add('trio4Seventh', 'mistake', [line, line - 1], about(seventh));
    if (now.length && r.end > line + HALF) add('resolution5', 'mistake', [line, line - 1], about(now[0]));
  }

  // The dissonance steps down to a consonance: at once, or after one other note or two eighths, in the middle of the bar.
  const held = [p, q].find((x) => x && barLineIn(x) !== null && barAt(x.end - 1) === barAt(r.start) && clash(x, x.end - 1).length);
  if (held && !seventhBelow(ex, whole, held.end - 1, held.n)) {
    const resolves = (x) => held.n.step - x.n.step === 1 && (!clash(x).length || onlyFourth(clash(x)));
    const more = about(clash(held, held.end - 1)[0]);
    const wrong = held === p ? !resolves(r) && !(place(r) === QUARTER && size(r) <= QUARTER) // it can still come
      : !resolves(p) && (size(p) === EIGHTH || !resolves(r));
    if (wrong) add('resolution5', 'mistake', [r.start, held.end - 1, held.start], more);
    // Without the holding over, two octaves would follow each other.
    if (held === p && resolves(r)) {
      const at = (cell, n) => whole.map((_, voice) => (voice === v || !sounding(ex, whole, voice, cell) ? null : interval(sounding(ex, whole, voice, cell), n)));
      const [before, now, after] = [at(held.start, held.n), at(held.end - 1, held.n), at(r.start, r.n)];
      now.forEach((iv, voice) => {
        if (iv?.kind === 'dissonant' && before[voice]?.simple === 1 && after[voice].simple === 1) add('heldParallel4', 'mistake', [r.start, held.end - 1, held.start], { interval: after[voice], voices: [voice, v].sort() });
      });
    }
  }
  // A dissonance needs a note on both sides, so it can't stand beside a rest.
  if (r.rested && !(k === 0 && r.start < CELLS) && clash(r).length) add('restDissonance', 'mistake', [r.start, r.start - 1], about(clash(r)[0]));
  else if (r.rests && clash(r, r.end - 1).length) add('restDissonance', 'mistake', [r.end, r.end - 1], { ...about(clash(r, r.end - 1)[0]), own: [r.end - 1] });
  if (!p) return marks;

  // ---------------- from the note before to this one
  const move = { places: [r.start, p.end - 1], bar: r.start, from: p.end - 1 };
  if (r.n.midi === p.n.midi) {
    // Played again: only the resolution of a held dissonance, when it came early (Bellermann, p. 185).
    const early = place(r) === HALF && size(p) === QUARTER && q && barLineIn(q) !== null && clash(q, q.end - 1).length && q.n.step - p.n.step === 1;
    if (!early) add('repeated2', 'mistake', [r.start, p.end - 1]);
  } else if (place(r)) {
    marks.push(...leapMarks(ex, v, p.n, r.n).map((m) => ({ ...m, ...move }))
      .filter((m) => !(m.id === 'leadingNoteUp' && inClosingBar(ex, r.start))).map((m) => (m.id === 'leadingNoteUp' ? { ...m, level: 'weak' } : m)));
  }
  if (isSixthRaised(ex, p.n) && r.n.midi !== p.n.midi && !isRaisedLeadingNote(ex, r.n)) add('leadingNoteUp', 'mistake', [r.start, p.end - 1]);
  if (!q) return marks;

  // ---------------- a dissonance away from the first beat
  const into = p.n.step - q.n.step, out = r.n.step - p.n.step;
  const cambiata = (a, b, c) => size(b) === QUARTER && b.n.step - a.n.step === -1 && c.n.step - b.n.step === -2 && clash(b).length && !clash(c).length;
  const from = [p.start, q.end - 1, r.start];
  if (o && place(q) === QUARTER && cambiata(o, q, p) && out !== 1) add('cambiataTurn', 'mistake', [r.start, p.start, q.start]);
  const found = place(p) && !(inClosingBar(ex, p.start) && p.end === endOf(ex)) ? clash(p) : [];
  // The second of two eighth notes may touch the note beside it and come back. Both of them may be in passing.
  const light = size(p) === EIGHTH && p.start % 2 === 1 && Math.abs(into) === 1 && Math.abs(out) === 1;
  if (found.length && !light && !(barLineIn(p) !== null && onlyFourth(found))) {
    const more = { ...about(found[0]), from: q.end - 1 };
    if (cambiata(q, p, r)) {
      if (place(p) === 6) add('trio3Late', 'weak', from, more);
    } else if (barLineIn(p) === null) {
      if (Math.abs(into) !== 1 || Math.abs(out) !== 1) add('trio3Leap', 'mistake', from, more);
      else if (place(r) && size(p) > EIGHTH && clash(r).length) add('trio3Row', 'mistake', from, more);
      else if (into !== out) size(p) === HALF ? add('trioPassBack', 'mistake', from, more) : add('trio3Back', 'weak', from, more);
    }
  }

  // ---------------- fifths and octaves with only one note between them
  if (place(r) === 0 && barAt(q.start) === barAt(p.start) && Math.abs(into) < 3 && place(q) % HALF === 0) {
    others(ex).forEach((voice) => {
      const [low, next] = [q, r].map((x) => sounding(ex, whole, voice, x.start));
      if (!low || !next) return;
      const before = interval(low, q.n), after = interval(next, r.n);
      if (!perfectAgain(before, after) || !sameWay(motion(low, next, q.n, r.n))) return;
      const more = { interval: after, voices: [voice, v].sort() }, all = [r.start, p.start, q.start];
      if (place(q) === 0 && size(p) === HALF) {
        const saved = after.simple === 5 && Math.abs(into) === 2;
        add(saved ? 'trioThirdLeap' : 'trioBeats', saved ? 'weak' : 'mistake', all, more);
      } else if (place(q) === HALF && Math.abs(out) < 3) add('trio3Near', 'weak', all, more);
    });
  }
  return marks;
}

// A held seventh under another voice would step down into an octave.
const seventhBelow = (ex, whole, cell, n) => clashAt(ex, whole, cell, n).find((m) => {
  const other = sounding(ex, whole, m.voices.find((x) => x !== ex.moving), cell);
  return m.interval.simple === 7 && n.midi < other.midi;
});

// ------------------------------------------------------- the line as a whole

function wholeMarks(ex, line, notes) {
  const marks = [], v = ex.moving;
  for (let bar = 1; bar < lastBar(ex) - (ex.part ? 0 : 1); bar++) {
    const chords = [0, 0.25, 0.5].map((at) => chordAt(ex, line, bar, at));
    if (!chords.every((chord) => chord.every(Boolean))) continue;
    const at = placeOf(ex, v, bar), places = ex.own.map((o) => placeOf(ex, o, bar)), first = chords[0];
    if (chords.every((chord) => chordKind(chord) === 'bare')) marks.push({ id: ex.names === FOUR ? 'quartetBare' : 'trioBare', level: 'weak', bar: at, places, voices: ex.own });
    if (!isHeld(ex, line, at) || !isSuspended(ex, bar, first)) continue;
    const bass = bassOf(first), above = others(ex).filter((x) => first[x] !== bass);
    if (bass === first[v]) continue;
    // The note that the dissonance steps to should not be there already, except in the lowest voice (Schenker, p. 98).
    const doubled = above.find((x) => first[x].step % 7 === (first[v].step + 6) % 7);
    if (doubled !== undefined) marks.push({ id: 'trio4Double', level: 'weak', bar: at, places, voices: [doubled, v].sort() });
    // The held ninth sounds empty with a fifth beside it (Bellermann, p. 216).
    if (interval(bass, first[v]).simple === 2 && above.every((x) => [1, 5].includes(interval(bass, first[x]).simple))) marks.push({ id: 'trio4Ninth', level: 'weak', bar: at, places, voices: ex.own });
  }
  return marks;
}

// ------------------------------------------------------------ public parts

const wholeOf = (ex, line) => ex.voices.map((given, v) => (v === ex.moving ? null : ex.own.includes(v) ? line.slice(ex.starts[v], ex.starts[v] + ex.tracks[v].length) : given));
const inLine = (ex, line) => line.slice(ex.starts[ex.moving], ex.starts[ex.moving] + ex.tracks[ex.moving].length);
const pieceOf = (ex, line) => ({ notes: notesOf(ex.tracks[ex.moving], inLine(ex, line)), whole: wholeOf(ex, line) });
const placeAt = (ex, cell) => ex.starts[ex.moving] + ex.tracks[ex.moving].findIndex((s) => cellOf(s) <= cell && cell < cellOf(s) + sizeOf(s));

export function check(ex, line) {
  const piece = pieceOf(ex, line), { notes, whole } = piece;
  const at = (cell) => notes.find((r) => r.start <= cell && cell < r.end) ?? null;
  const marks = ex.cantus.flatMap((_, bar) => barLevel(ex, whole, bar, bar ? at(bar * CELLS - 1) : null, bar ? at(bar * CELLS) : notes[0]?.start < CELLS ? notes[0] : null));
  const last = at(endOf(ex) - 1);
  if (last && !ex.part) marks.push(...closeLevel(ex, whole, last));
  notes.forEach((_, k) => marks.push(...noteLevel(ex, piece, k).map((m) => ({ ...m, bar: placeAt(ex, m.bar), places: m.places.map((c) => placeAt(ex, c)), ...(m.from !== undefined && { from: placeAt(ex, m.from) }), ...(m.own && { own: m.own.map((c) => placeAt(ex, c)) }) }))));
  marks.push(...silences({ slots: ex.tracks[ex.moving], part: ex.part }, notes, endOf(ex)).map((m) => ({ ...m, bar: placeAt(ex, m.bar), places: [placeAt(ex, m.bar)], voices: [ex.moving] })));
  const full = line.every((n, i) => n || ex.slots[i].rest);
  marks.push(...wholeMarks(ex, line, notes));
  if (!ex.part) marks.push(...lineMarks(ex, line));
  if (full && !ex.part) {
    if (!notes.some((r) => barLineIn(r) !== null && r.end <= endOf(ex) - CELLS)) marks.push({ id: 'noTies', level: 'weak', bar: null });
    marks.push(...balanceMarks(notes).map((m) => ({ ...m, bar: placeAt(ex, m.bar), places: [placeAt(ex, m.bar)], voices: [ex.moving] })));
    if (!closeIsHeld(ex, notes)) marks.push({ id: 'trio5Close', level: 'weak', bar: null });
  }
  return inOrder(ex, sortMarks(once(marks), full));
}
const closeIsHeld = (ex, notes) => notes.some((r) => barLineIn(r) === endOf(ex) - CELLS);
// The same thing can come up from two sides.
const once = (marks) => marks.filter((m, i) => marks.findIndex((x) => x.id === m.id && x.bar === m.bar && String(x.voices) === String(m.voices)) === i);

// Can the lines still be finished after these notes? It looks for one way, with plain rhythms. from: the number of notes that
// it takes as they are. The ones after that it goes through again, together with what is still missing in the other voices.
const memory = new WeakMap(); // what was worked out before, for each cantus
// The looking can take very long, above all in four voices, and when a voice in whole notes is written before the one in mixed
// notes. So it stops after a number of steps, and a note without a known way gets a mark that says so. That is also why the voice in
// mixed notes comes first: see emptyPlaces in exercise/line.js.
const STEPS = 500000, LOOKS = Array(4).fill(3000);
const WAYS = 400, ways = new WeakMap(); // the last ways that were found, for each cantus
const TOO_LONG = Symbol('too long');
function canFinish(ex, notes, whole, from) {
  const slow = ex.own.filter((v) => v !== ex.moving);
  const open = slow.filter((v) => whole[v].includes(null)).length, written = notes.at(-1)?.start === endOf(ex);
  // A way that was found before often still holds, or nearly: it is tried first.
  const found = ways.get(ex.cantus) ?? ways.set(ex.cantus, []).get(ex.cantus);
  const same = (way) => notes.filter((r) => way.list.some((x) => x.start === r.start && x.n.name === r.n.name)).length + slow.reduce((sum, v) => sum + whole[v].filter((n, bar) => n && way.whole[v][bar]?.name === n.name).length, 0);
  const hint = found.filter((way) => way.moving === ex.moving).map((way) => [same(way), way]).sort((a, b) => b[0] - a[0])[0]?.[1];
  // One wrong turn early on can cost all the steps. So first it takes a few short looks, each in another order.
  for (const [look, steps] of [...LOOKS.entries(), ...(written || !open ? [[LOOKS.length, STEPS]] : [])]) {
    try {
      const way = findEnd(ex, notes, whole, from, steps, look, look ? undefined : hint);
      if (way) found.splice(0, found.length, { ...way, moving: ex.moving }, ...found.slice(0, WAYS - 1));
      return Boolean(way);
    } catch (stop) {
      if (stop !== TOO_LONG) throw stop;
    }
  }
  return null; // not known
}
// Gives the lines to the end, or false.
function findEnd(ex, notes, whole, from, steps, look, hint) {
  let turn = look * 7919;
  const chance = () => (turn = (turn * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  // The nearest notes first. After the first look not always.
  const byDistance = (list, n) => list.map((x) => [Math.abs(x.midi - n.midi) + (look ? 7 * chance() : 0), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const first = (list, is) => (hint ? [...list].sort((a, b) => is(b) - is(a)) : list); // what the hint has comes first
  const hinted = (cell) => hint?.list.find((r) => r.start === cell);
  if (!memory.has(ex.cantus)) memory.set(ex.cantus, { known: new Map(), bars: new Map() });
  const { known, bars } = memory.get(ex.cantus);
  const end = endOf(ex), slow = ex.own.filter((v) => v !== ex.moving);
  const mine = candidates(ex, placeOf(ex, ex.moving, 1)), theirs = Object.fromEntries(slow.map((v) => [v, candidates(ex, placeOf(ex, v, 1))]));
  const closing = (v) => candidates(ex, placeOf(ex, v, lastBar(ex)));
  const ahead = (cell) => slow.map((v) => whole[v].slice(barAt(cell)).map((n) => n?.name ?? '').join()).join(';'); // what is already written there

  // Everything about the last note of the list, and about the bars that begin with it or while it lasts.
  const good = (list, whole) => {
    if (!steps--) throw TOO_LONG;
    const r = list.at(-1), before = list.at(-2) ?? null;
    if (!fine(noteLevel(ex, { notes: list, whole }, list.length - 1))) return false;
    const line = place(r) === 0 ? r.start : barLineIn(r);
    if (list.length === 1 && r.start < CELLS && !goodBar(whole, 0, null, r)) return false;
    if (line && !goodBar(whole, barAt(line), line === r.start ? before : r, r)) return false;
    return ex.part || r.end !== end || fine(closeLevel(ex, whole, r));
  };
  // The bar that begins at this time needs a note in the other voices. Where there is none yet, it tries them all.
  function* wholes(whole, cell) {
    const bar = barAt(cell), empty = cell % CELLS ? undefined : slow.find((v) => !whole[v][bar]);
    if (empty === undefined) return yield whole;
    const near = whole[empty][bar - 1];
    const list = bar === lastBar(ex) ? closing(empty) : theirs[empty];
    const inOrder = near ? byDistance(list, near) : look ? byDistance(list, list[Math.floor(chance() * list.length)]) : list;
    for (const n of first(inOrder, (x) => x.name === hint.whole[empty][bar]?.name)) {
      const next = whole.map((notes, v) => (v === empty ? notes.map((old, i) => (i === bar ? n : old)) : notes));
      if (goodBar(next, bar, null, null)) yield* wholes(next, cell);
    }
  }
  // The same bars come back many times, so the outcome is remembered.
  function goodBar(whole, bar, before, now) {
    const key = [bar, now?.start, before?.n.name, now?.n.name, ...whole.map((_, v) => (v === ex.moving ? '' : `${bar && sounding(ex, whole, v, bar * CELLS - 1)?.name} ${sounding(ex, whole, v, bar * CELLS)?.name}`))].join();
    if (!bars.has(key)) bars.set(key, fine(barLevel(ex, whole, bar, before, now)));
    return bars.get(key);
  }
  const some = (list, test) => { for (const x of list) { const way = test(x); if (way) return way; } return false; };
  // Only a few lines lead into the close, and with quarter notes there are thousands that don't. So they are tried only
  // when the close is all that is left.
  const nearEnd = notes.length > 0 && notes.at(-1).end >= end - CELLS;
  const lengths = (list, last) => waysOn(ex, list).filter(({ length }) => length !== QUARTER || last.end % HALF || nearEnd || last.end < end - CELLS || ex.part);
  const goOn = (list, whole) => {
    const last = list.at(-1);
    if (last.end > end) return last.start === end && { list, whole }; // the last note is a new one, not one that is held
    const early = barAt(list.at(-2)?.start ?? last.start), late = barAt(last.end - 1);
    const key = [nearEnd, list.slice(-3).map((r) => r.n.name + r.start).join(), last.end, slow.map((v) => whole[v].slice(early, late + 1).map((n) => n?.name).join()).join(';'), ahead(last.end), notes.slice(list.length).map((r) => r.n.name + r.end).join()].join('|');
    if (!known.has(key)) known.set(key, search(list, last, whole));
    const way = known.get(key);
    return way && { list: [...list.slice(0, -1), ...way.list.filter((r) => r.start >= last.start)], whole: whole.map((notes, v) => notes?.map((n, bar) => (bar <= late ? n : way.whole[v][bar]))) };
  };
  // The next note is there already. What the other voices still need in its bars is tried.
  const passes = (list, r, whole) => some(wholes(whole, list.length ? r.start : 0), (now) => some(wholes(now, barLineIn(r) ?? r.start), (then) => {
    const next = [...list, r];
    return good(next, then) && goOn(next, then);
  }));
  const search = (list, last, whole) => {
    if (list.length < notes.length) return passes(list, notes[list.length], whole);
    const before = hinted(last.start), next = hinted(last.end);
    const near = first(byDistance(last.end === end ? closing(ex.moving) : mine, last.n), (n) => n.name === next?.n.name);
    const on = first(lengths(list, last), ({ held, length }) => (held ? before?.end > last.end : next?.end - next?.start >= length));
    return some(wholes(whole, last.end), (now) => some(on, ({ held, length }) => {
      if (held) return good(held, now) && goOn(held, now);
      return some(near, (n) => {
        if (n.midi === last.n.midi && last.start % HALF !== QUARTER) return false; // that would only be a longer note
        const next = [...list, { n, start: last.end, end: last.end + length }];
        return good(next, now) && goOn(next, now);
      });
    }));
  };
  if (from) return goOn(notes.slice(0, from), whole);
  if (notes.length) return passes([], notes[0], whole);
  // Nothing is written in the moving voice yet: it comes in after a half rest.
  return some(wholes(whole, 0), (now) => some(first(mine, (n) => n.name === hinted(HALF)?.n.name), (n) => {
    const list = [{ n, start: HALF, end: CELLS }];
    return good(list, now) && goOn(list, now);
  }));
}

// May this note stand here, and if not, why? A new note gets the length ex.size, a note that is there keeps its own.
export function judge(ex, line, i, n) {
  const { ex: now, line: written, place: here } = putIn(ex, line, i, n);
  const { mistakes, weak } = check(now, written);
  // A low note can also come below the others and change what they make together.
  const without = putIn(ex, line, i, null);
  const nameOf = (slots) => (m) => [m.id, m.voices, slots[m.bar]?.bar].join(' ');
  const known = new Set(check(without.ex, without.line).mistakes.map(nameOf(without.ex.slots)));
  const near = (m) => m.places?.includes(here) || (m.level === 'mistake' && (m.from === here || !known.has(nameOf(now.slots)(m))));
  const reasons = mistakes.filter(near);
  const { notes, whole } = pieceOf(now, written);
  // The way ahead only counts while the moving voice goes on from the beginning without a gap.
  const joined = notes.every((r, k) => (k ? r.start === notes[k - 1].end : r.start <= HALF));
  // What sounds wrong while a voice is missing can still come right, for instance when that voice goes below the others.
  const isOpen = (m) => [m.bar, ...(m.places ?? [])].some((k) => now.slots[k] && whole.some((notes, v) => v !== ex.moving && !notes[now.slots[k].bar]));
  // It may be the notes around it that leave no way, also without this one. That shouldn't make every note look bad, so then only what
  // comes after them counts.
  const tried = joined && !notes.some((r) => r.rests) && reasons.every(isOpen);
  let ends = tried ? canFinish(now, notes, whole, 0) : null;
  if (ends === false && !reasons.length && known.size) {
    const before = pieceOf(without.ex, without.line), wayBefore = canFinish(without.ex, before.notes, before.whole, 0);
    if (wayBefore === false) ends = canFinish(now, notes, whole, notes.length);
  }
  if (ends === false && !reasons.length) reasons.push({ id: 'deadEnd', level: 'mistake', bar: here, places: [here] });
  if (ends) reasons.length = 0;
  const unsure = ends === null && tried && !reasons.length ? [{ id: 'notSure5', level: 'weak', bar: here, places: [here] }] : [];
  return { allowed: !reasons.length, reasons, weak: [...unsure, ...weak.filter((m) => isAbout(m, here))] };
}

// The notes that may stand in this place.
export const openAt = (ex, line, i) => candidates(ex, i).filter((n) => judge(ex, line, i, n).allowed);

// ------------------------------------- the line as it is stored, and writing in it

export { withPlaces };
// The voice in whole notes as it is, and the other one as a row of eighth notes: see rhythm.js.
export const cellsOf = (ex) => ex.own.reduce((sum, v) => sum + (v === ex.moving ? endOf(ex) + 1 : ex.cantus.length), 0);
export const toRow = (ex, line) => ex.own.flatMap((v) => (v === ex.moving ? rowOf(ex.tracks[v], inLine(ex, line), ex.cantus.length) : line.slice(ex.starts[v], ex.starts[v] + ex.tracks[v].length)));
export function fromRow(ex, row) {
  const slots = [], line = [];
  let from = 0;
  for (const v of ex.own) {
    const long = v === ex.moving ? endOf(ex) + 1 : ex.cantus.length, part = row.slice(from, from += long);
    const written = v === ex.moving ? placesOf(part, Math.min(HALF, ex.tracks[v][0].at * CELLS)) : { slots: ex.tracks[v], line: part };
    slots.push(...written.slots.map((s) => ({ ...s, voice: v })));
    line.push(...written.line);
  }
  return { slots, line };
}

// The moving voice rests until its first note, when that is in the first bar.
export function waits(ex, row) {
  const from = ex.own.filter((v) => v < ex.moving).length * ex.cantus.length, to = from + endOf(ex) + 1;
  return ex.own.includes(ex.moving) ? [...row.slice(0, from), ...comesIn(row.slice(from, to), Math.min(HALF, ex.tracks[ex.moving][0].at * CELLS)), ...row.slice(to)] : row;
}

// Puts a note, or null, in place i of the line, and works out the places again.
export function putIn(ex, line, i, n, length = sizeFor(ex, line, i, n)) {
  const { voice } = ex.slots[i];
  if (voice !== ex.moving) return { ex, line: line.map((old, k) => (k === i ? n : old)), place: i };
  const cell = cellOf(ex.slots[i]);
  const row = toRow(ex, line);
  let from = 0;
  for (const v of ex.own) if (v < voice) from += ex.cantus.length;
  const grid = row.slice(from, from + endOf(ex) + 1);
  const written = put(grid, cell, length, n);
  const next = fromRow(ex, [...row.slice(0, from), ...written, ...row.slice(from + grid.length)]);
  const now = withPlaces(ex, next.slots);
  return { ex: now, line: next.line, place: placeAt(now, cell) };
}

// For tools/find-trio-florid.mjs, which builds a line note by note.
export const rules = { noteLevel, barLevel, closeLevel };
