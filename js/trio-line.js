// Three or four voices, of which one moves in short notes. This turns the rules of one species into what the app asks for:
// check a line, and say which notes can still stand in a place.
//
// The rules look at the moving voice note by note, always with the whole chord around it, from the top down.
// k counts the notes of that voice.
//   noteMarks(ex, k, chord)            one note
//   stepMarks(ex, k, from, to)         the note before it and this one
//   turnMarks(ex, k, a, b, c)          three in a row, of which c is the last
//   wholeMarks(ex, line)               everything else, which may only be remarks

import { interval } from './music.js';
import { sortMarks } from './melody.js';
import { placeOf, chordAt, inOrder, candidates, fine, judgeWith } from './trio.js';
import { lineMarks } from './chords.js';

export function rulesOf({ noteMarks, stepMarks, turnMarks, wholeMarks = () => [] }) {
  const track = (ex) => ex.tracks[ex.moving];
  const otherVoice = (ex) => ex.own.find((v) => v !== ex.moving);

  function check(ex, line) {
    const chords = track(ex).map(({ bar, at }) => chordAt(ex, line, bar, at));
    const marks = chords.flatMap((chord, k) => [
      ...noteMarks(ex, k, chord),
      ...(k ? stepMarks(ex, k, chords[k - 1], chord) : []),
      ...(k > 1 && [k - 2, k - 1, k].every((i) => chords[i][ex.moving]) ? turnMarks(ex, k, chords[k - 2], chords[k - 1], chord) : []),
    ]);
    const full = line.every(Boolean);
    marks.push(...wholeMarks(ex, line));
    if (!ex.part) marks.push(...lineMarks(ex, line));
    return inOrder(ex, sortMarks(marks, full));
  }

  // Ways from each place to the beginning and to the end that break no rule. What it finds is remembered,
  // so only the first time takes a while.
  const memory = new WeakMap();
  function search(ex, line) {
    if (!memory.has(ex)) memory.set(ex, { chords: allChords(ex), steps: new Map(), later: new Map(), earlier: new Map() });
    const { chords, steps, later, earlier } = memory.get(ex);
    const slots = track(ex), last = slots.length - 1;
    const other = otherVoice(ex);

    // The notes that are written, for each place of the moving voice. They leave fewer chords to choose from.
    const written = slots.map((slot) => ex.own.map((v) => line[placeOf(ex, v, slot.bar, slot.at)]?.name ?? '').join(' '));
    const optionsAt = (k) => chords[k].filter((c) => c.names.every((name, v) => { const p = placeOf(ex, ex.own[v], slots[k].bar, slots[k].at); return !line[p] || line[p].name === name; }));
    // Most steps already fail with one voice left out, and there are far fewer of those to try.
    const known = (key, make) => {
      if (!steps.has(key)) steps.set(key, make());
      return steps.get(key);
    };
    const without = (chord, v) => chord.map((n, k) => (k === v ? null : n));
    const canStep = (k, from, to) => {
      const inBar = slots[k].at > 0;
      if (inBar && from.base !== to.base) return false;
      if (!known(k + from.chord[ex.moving].name + to.chord[ex.moving].name, () => fine(stepMarks(ex, k, without(from.chord, other), without(to.chord, other))))) return false;
      if (inBar || other === undefined) return true;
      if (!known(k + from.base.name + ' ' + to.base.name, () => fine(stepMarks(ex, k, without(from.chord, ex.moving), without(to.chord, ex.moving))))) return false;
      if (!from.to.has(to)) from.to.set(to, fine(stepMarks(ex, k, from.chord, to.chord)));
      return from.to.get(to);
    };
    const canTurn = (k, a, b, c) => fine(turnMarks(ex, k, a.chord, b.chord, c.chord));
    const remember = (map, key, make) => {
      if (map.size > 400) map.clear();
      if (!map.has(key)) map.set(key, make());
      return map.get(key);
    };
    // For each chord at place k the ones that can follow, with a way from there to the end.
    const after = (k) => remember(later, k + '|' + written.slice(k).join(','), () => {
      const next = k + 1 < last ? after(k + 1) : null, options = optionsAt(k + 1);
      return new Map(optionsAt(k).map((a) => [a, options.filter((b) => canStep(k + 1, a, b) && (!next || next.get(b).some((c) => canTurn(k + 2, a, b, c))))]));
    });
    const until = (k) => remember(earlier, k + '|' + written.slice(0, k + 1).join(','), () => {
      const previous = k > 1 ? until(k - 1) : null, options = optionsAt(k - 1);
      return new Map(optionsAt(k).map((c) => [c, options.filter((b) => canStep(k, b, c) && (!previous || previous.get(b).some((a) => canTurn(k, a, b, c))))]));
    });
    return { after, until, optionsAt, canTurn, last };
  }

  // With three voices to write there are far too many chords to go through all of them. Then it looks for one way to the
  // end, and remembers from where there is none.
  const deep = new WeakMap();
  function canFinish(ex, line) {
    if (!deep.has(ex)) deep.set(ex, { bars: new Map(), notes: new Map(), steps: new Map(), known: new Map() });
    const { bars, notes, steps, known } = deep.get(ex);
    const slots = track(ex), v = ex.moving, last = slots.length - 1;
    const slow = ex.own.filter((o) => o !== v);
    const remember = (map, key, make) => {
      if (!map.has(key)) map.set(key, make());
      return map.get(key);
    };
    const given = (k) => ex.own.map((o) => [o, line[placeOf(ex, o, slots[k].bar, slots[k].at)]]).filter(([, n]) => n);
    const written = slots.map((_, k) => given(k).map(([o, n]) => o + n.name).join(' '));
    const fits = (k) => { const all = given(k); return (chord) => all.every(([o, n]) => chord[o].name === n.name); };
    // The chords that can begin a bar. While notes are missing, only what clashes with every bass is left out.
    const begins = (k) => remember(bars, k, () => {
      const { bar, at } = slots[k];
      let chords = [ex.voices.map((_, o) => (ex.own.includes(o) ? null : chordAt(ex, line, bar, at)[o]))];
      for (const o of [...slow, v]) {
        chords = chords.flatMap((chord) => candidates(ex, placeOf(ex, o, bar, at)).map((n) => chord.map((old, x) => (x === o ? n : old))));
        if (o !== v) chords = chords.filter((chord) => chord.every((n, x) => !n || x === o || x === v || ![2, 7].includes(interval(n, chord[o]).simple)));
      }
      return chords.filter((chord) => fine(noteMarks(ex, k, chord)));
    });
    // The chords inside a bar: only the moving voice goes on.
    const goesOn = (k, from) => remember(notes, k + '|' + from.map((n, o) => (o === v ? '' : n.name)).join(), () => {
      const now = chordAt(ex, line, slots[k].bar, slots[k].at);
      return candidates(ex, placeOf(ex, v, slots[k].bar, slots[k].at)).map((n) => from.map((old, o) => (o === v ? n : ex.own.includes(o) ? old : now[o]))).filter((chord) => fine(noteMarks(ex, k, chord)));
    });
    // A mistake on the way is between two voices or in one, so each pair is tried only once.
    const voices = ex.names.map((_, o) => o);
    const pairs = voices.flatMap((a) => voices.slice(a + 1).filter((b) => ex.own.includes(a) || ex.own.includes(b)).map((b) => [a, b]));
    const alone = (chord, a, b) => chord.map((n, o) => (o === a || o === b ? n : null));
    const canStep = (k, from, to) => pairs.every(([a, b]) => remember(steps, `${k} ${a}${b}${from[a].name}${to[a].name}${from[b].name}${to[b].name}`, () => fine(stepMarks(ex, k, alone(from, a, b), alone(to, a, b)))))
      && fine(stepMarks(ex, k, from, to));
    const far = (from, to) => ex.own.reduce((sum, o) => sum + Math.abs(to[o].midi - from[o].midi), 0);
    const names = (chord) => ex.own.map((o) => chord[o].name).join('');
    const goOn = (k, before, now) => k === last || remember(known, `${k}|${before ? names(before) : ''}|${names(now)}|${written.slice(k + 1).join()}`, () => {
      const inside = slots[k + 1].at > 0;
      const next = (inside ? goesOn(k + 1, now) : begins(k + 1)).filter(fits(k + 1));
      const near = next.length > 1 ? next.map((c) => [far(now, c), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c) : next;
      return near.some((c) => canStep(k + 1, now, c) && (!before || fine(turnMarks(ex, k + 1, before, now, c))) && goOn(k + 1, now, c));
    });
    if (known.size > 60000) known.clear();
    return begins(0).filter(fits(0)).some((chord) => goOn(0, null, chord));
  }

  // The notes that can stand in this place, so that the rest can still be completed without a mistake.
  function openAt(ex, line, i) {
    if (ex.own.filter((v) => v !== ex.moving).length > 1) return candidates(ex, i).filter((n) => canFinish(ex, line.map((old, k) => (k === i ? n : old))));
    const { after, until, optionsAt, canTurn, last } = search(ex, line);
    const { voice, bar } = ex.slots[i];
    const here = voice === ex.moving ? i - ex.starts[voice] : track(ex).findIndex((s) => s.bar === bar);
    const before = here ? until(here) : null, next = here < last ? after(here) : null;
    const open = optionsAt(here).filter((b) => (!before ? next.get(b).length : !next ? before.get(b).length : before.get(b).some((a) => next.get(b).some((c) => canTurn(here + 1, a, b, c)))));
    const found = new Map(open.map(({ chord }) => [chord[voice].name, chord[voice]]));
    return [...found.values()].sort((a, b) => a.midi - b.midi);
  }

  // Every chord that can stand at each place of the moving voice. "base" are the notes that last the whole bar.
  function allChords(ex) {
    const other = otherVoice(ex);
    const bases = ex.cantus.map((_, bar) => (other === undefined ? [null] : candidates(ex, placeOf(ex, other, bar))));
    return track(ex).map(({ bar, at }, k) => {
      const given = chordAt(ex, [], bar, at);
      return bases[bar].flatMap((base) => candidates(ex, placeOf(ex, ex.moving, bar, at)).map((n) => {
        const chord = given.map((old, v) => (v === ex.moving ? n : v === other ? base : old));
        return { chord, base, names: ex.own.map((v) => chord[v].name), to: new Map() };
      })).filter(({ chord }) => fine(noteMarks(ex, k, chord)));
    });
  }

  const judge = (ex, line, i, n) => judgeWith({ check, openAt }, ex, line, i, n);
  return { check, openAt, judge, search };
}
