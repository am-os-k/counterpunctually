// Three voices, of which one moves in short notes. This turns the rules of one species into what the app asks for:
// check a line, and say which notes can still stand in a place.
//
// The rules look at the moving voice note by note, always with the whole chord around it, from the top down.
// k counts the notes of that voice.
//   noteMarks(ex, k, chord)            one note
//   stepMarks(ex, k, from, to)         the note before it and this one
//   turnMarks(ex, k, a, b, c)          three in a row, of which c is the last
//   wholeMarks(ex, line)               everything else, which may only be remarks

import { sortMarks } from './melody.js';
import { placeOf, chordAt, lineMarks, inOrder, candidates, fine, judgeWith } from './trio.js';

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
    if (full && !ex.part) marks.push(...lineMarks(ex, line));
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

  // The notes that can stand in this place, so that the rest can still be completed without a mistake.
  function openAt(ex, line, i) {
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
    return track(ex).map(({ bar, at }, k) => bases[bar].flatMap((base) => candidates(ex, placeOf(ex, ex.moving, bar, at)).map((n) => {
      const chord = ex.voices.map((notes, v) => (v === ex.moving ? n : v === other ? base : notes[bar]));
      return { chord, base, names: ex.own.map((v) => chord[v].name), to: new Map() };
    })).filter(({ chord }) => fine(noteMarks(ex, k, chord))));
  }

  const judge = (ex, line, i, n) => judgeWith({ check, openAt }, ex, line, i, n);
  return { check, openAt, judge, search };
}
