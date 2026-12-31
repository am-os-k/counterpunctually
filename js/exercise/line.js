// Questions about your line as it stands: what is still empty, how long the notes are, and what can come next. Nothing here changes it.

import { interval } from '../music.js';
import * as florid from '../florid.js';
import * as harmony from '../harmony.js';
import * as melody from '../melody.js';
import { cellOf, sizeOf, fitting, dotted } from '../rhythm.js';
import {
  state, blocked, line, places, myPlaces, mixed, finding, isFree, isGiven, isRest, before, onStaff, rangeAt, guided, judge, mine,
  candidates, isOpen, isEnded, freeVoices, inChorale, trio, barOf, ex, under, tied, shownLine, openAt, openNotes, check, chosen,
} from './open.js';

// Your line as it will be when you write in this bar.
export function lineFor(bar) {
  const drop = bar !== state.selected && blocked();
  return line().map((n, i) => (drop && i === state.selected ? null : n));
}

// On a note that is there, the buttons show and change its length. In an empty place or on a rest they set the length of what you
// write next. All of it is described in docs/note-entry.md.
export const cellHere = (i = state.selected) => cellOf(myPlaces()[i]);
export const lengthHere = () => (line()[state.selected] ? sizeOf(myPlaces()[state.selected]) : fitting(state.size, cellHere()));
export const placeAt = (cell, voice) => myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) <= cell && cell < cellOf(slot) + sizeOf(slot));
export const endAt = (place) => cellOf(myPlaces()[place]) + sizeOf(myPlaces()[place]);

export const canWrite = () => mixed && state.view === 'mine' && !finding() && isFree(state.selected);

export const withDot = () => dotted(lengthHere()) ?? Infinity; // or without it again

// Which note does the tie button change? The selected one when it repeats the note before it, or else the note after it does.
export function tieHere() {
  const l = line(), slots = myPlaces();
  return [state.selected, state.selected + 1].find((i) => i > 0 && l[i] && !isGiven(i) && l[i - 1]?.midi === l[i].midi
    && slots[i - 1].voice === slots[i].voice && endAt(i - 1) === cellOf(slots[i])) ?? -1;
}

export const hasOwnNotes = () => line().some((n, i) => (n || isRest(i)) && !isGiven(i));

// The bar that arrow keys and ♭ ♮ ♯ work on: the one you are reading about.
export const activeBar = () => (line()[state.selected] ? state.selected : state.explain);

// In three voices an empty bar begins at the note before, or in the middle of the range.
export const nearby = (i) => line()[before(i)] ?? (before(i + 1) === i ? line()[i + 1] : null) ?? onStaff(Math.round((rangeAt(i)[0].step + rangeAt(i)[1].step) / 2));

// Clicking on a green C♯ gives C♯, not C.
export function forGuided(bar, n) {
  if (!guided()) return n;
  const base = lineFor(bar);
  if (judge(mine(), base, bar, n).allowed) return n;
  const same = candidates(mine(), bar).find((c) => c.step === n.step && c.name !== n.name && judge(mine(), base, bar, c).allowed);
  return same ?? n;
}

const bassFirst = (i) => inChorale && places()[i].voice === 3; // as Bach taught it
// With two lines to write, you fill one bar in both before you go on. In a piece of your own you write one voice after the other,
// the one in mixed notes first: see STEPS in trio5.js.
export function emptyPlaces() {
  const empty = [...line().keys()].filter((i) => !line()[i] && !isRest(i) && !isGiven(i)); // the copy in a canon fills itself
  const last = isEnded() ? Infinity : ex.cantus.length; // the last bar is there to show that it goes on
  // In an imitation a voice that hasn't come in yet waits until you say so.
  const isSilent = (i) => freeVoices && !line().some((n, k) => n && places()[k].voice === places()[i].voice);
  if (isOpen) return empty.filter((i) => barOf(i) < last).sort((a, b) => isSilent(a) - isSilent(b) || startOf(a) - startOf(b) || (freeVoices ? 0 : (places()[a].voice === ex.moving) - (places()[b].voice === ex.moving))); // 0, because Safari changes the order after a false
  if (chosen.piece) return mixed && trio ? empty.sort((a, b) => (places()[b].voice === ex.moving) - (places()[a].voice === ex.moving)) : empty;
  return trio ? empty.sort((a, b) => barOf(a) - barOf(b) || (places()[b].length === 1) - (places()[a].length === 1) || places()[a].at - places()[b].at || bassFirst(b) - bassFirst(a)) : empty; // the whole note first
}
// When a place comes, in whole notes from the beginning of the first bar.
export const timeOf = (slot) => (inChorale ? harmony.timeOf(ex, slot) : slot.bar + slot.at);
export const startOf = (i) => timeOf(places()[i]);
// What you hear and play from: the selected note, or what you clicked on in a voice that isn't yours.
export const momentHere = () => (state.moment?.selected === state.selected ? state.moment.slot : null);

// In the weak half, or when it is held over, a dissonance is nothing to be alarmed about.
export const labelOf = (i, n) => {
  const iv = interval(under(i), n);
  return (places()[i].at || tied(shownLine(), i)) && iv.kind === 'dissonant' ? { ...iv, kind: 'passing' } : iv;
};

export function allowedNow() {
  const without = line().map((n, i) => (i === state.selected ? null : n));
  return mixed || trio ? openAt(mine(), without, state.selected) : openNotes(ex, without)[state.selected];
}

// The colour of a note says whether the note itself fits. What is unusual about its length stands in the panel.
export const aboutNote = (m) => !florid.ABOUT_LENGTHS.includes(m.id);
export function lengthRemarks() {
  const [first, ...others] = allowedNow().map((n) => remarksOn(state.selected, n).filter((m) => !aboutNote(m)));
  return first?.filter((m) => others.every((marks) => marks.some((x) => x.id === m.id))) ?? [];
}

// What is worth another look when this allowed note stands in place i of the line, also because of the notes after it.
export function remarksOn(i, n, l = line()) {
  if (mixed) return judge(mine(), l, i, n).weak; // there the places change with the note
  return check(ex, l.map((old, k) => (k === i ? n : old))).weak.filter((m) => melody.isAbout(m, i));
}
