// Everything that changes your line or goes to another place in it, and the answers you give in "Find the mistakes".

import { fromStep, note, fromMidi } from '../music.js';
import * as imitation from '../imitation.js';
import * as harmony from '../harmony.js';
import { sizeOf, dotted, roomAt, cellOf, REST } from '../rhythm.js';
import { guessBar, guessReason, showAll, showNext, restart } from '../drills.js';
import { stopPlaying } from '../player.js';
import { $, markPassed } from '../page.js';
import { t } from '../content.js';
import { finishPart, keepMelody } from '../works.js';
import { drawPath } from '../path.js';
import { copiedFrom } from './pair.js';
import {
  state, mode, line, rhythms, blocked, lines, places, trio, drill, LAST, looking, isFree, isRest, myPlaces, freeVoices, guided, mine,
  mixed, florids, unpack, waits, pack, asStored, saveLines, saveRepair, lineWithMistakes, passed, tied, finding, isGiven, isCopied, barOf, rangeAt, inRange, inChorale, ex, narrow, emptyLine, under,
  onStaff, check, chosen, act, isOpen, isEnded, keepRoom, pieceWith, pieceNow, takePiece, barsWritten, setPiece, barsNeeded, shortest,
} from './open.js';
import { cellHere, placeAt, canWrite, lengthHere, withDot, tieHere, endAt, emptyPlaces, startOf, hasOwnNotes, activeBar, nearby } from './line.js';
import { score } from './picture.js';
import { draw, notify, showStaves, drawAndShowPanel } from './screen.js';
import { sound } from './playing.js';

// ------------------------------------------------------------------- your line

// A piece that grows has the right number of bars again after each change.
function redraw() {
  keepRoom();
  draw();
}

function remember() {
  state.undo.push({ mode, ex, line: [...line()], places: rhythms[mode], selected: state.selected });
  if (state.undo.length > 200) state.undo.shift();
}

// A blocked note doesn't stay behind when you go somewhere else.
export function dropBlocked() {
  if (!blocked()) return;
  lines.guided[state.selected] = null;
  copyAgain();
}
// In a canon the other voice changes with yours, and so do the places. Returns where this place is now.
function copyAgain(place = state.selected) {
  if (!ex.canon) return place;
  const cell = cellHere(place), { voice } = myPlaces()[place];
  unpack(mode, pack(mode, line()));
  return placeAt(cell, voice);
}

// moment: what you clicked on in a voice that isn't yours, when no note of yours begins there.
export function select(bar, goingOn = false, moment = null) {
  if (drill) drill.asking = drill.fine = null;
  if (bar !== state.selected && blocked()) {
    const to = ex.canon && myPlaces()[bar];
    dropBlocked();
    if (to) bar = placeAt(cellOf(to), to.voice);
  }
  state.selected = state.explain = Math.max(0, Math.min(LAST(), bar));
  state.moment = moment && { selected: state.selected, slot: moment };
  takeLength(goingOn);
  redraw();
  score.turnTo(state.selected);
  $('.score-card').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on a phone it may have scrolled away
  if (looking()) $('#panel .here')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // there the score stays in view
}

// The arrow keys, and the arrows beside the piano on a phone: to the note before or after. Nothing is written.
export function move(direction) {
  state.showResult = false;
  select(state.selected + direction);
}
const LENGTHS = [8, 4, 2, 1]; // without a dot
// goingOn: you have just written something, and what you chose for it stays chosen, unless a note is there.
function takeLength(goingOn = false) {
  const i = state.selected;
  if (!isFree(i) || (goingOn && isRest(i))) return;
  if (line()[i] || isRest(i)) state.size = sizeOf(myPlaces()[i]);
  // As long as you copy the other voice, the length of the next note is known.
  else if (freeVoices && guided()) {
    const copied = imitation.lengthToCome(mine(), line(), i);
    if (copied) state.size = [...LENGTHS, dotted(4), dotted(2)].includes(copied) ? copied : LENGTHS.find((size) => size <= copied);
  }
}

// Puts a note, a rest or null in the line and works out the places again. Returns the place where it now stands.
function putNote(n, bar, size) {
  if (!mixed) {
    line()[bar] = n;
    return bar;
  }
  const written = florids.putIn(mine(), line(), bar, n, size);
  [lines[mode], rhythms[mode]] = [written.line, written.ex.slots];
  return written.place;
}

// The first bar gets its rests. Returns where the note in this place is now.
function restUntil(bar) {
  const cell = cellHere(bar), { voice } = myPlaces()[bar];
  unpack(mode, waits(pack(mode, line())));
  return placeAt(cell, voice);
}

export function setLength(size) {
  if (!canWrite() || size > roomAt(cellHere())) return;
  const n = line()[state.selected], changes = n && size !== lengthHere();
  state.size = size;
  if (changes) {
    remember();
    state.selected = state.explain = putNote(n, state.selected, size);
    state.result = null;
    saveLines();
    stopPlaying();
  }
  redraw();
}
export const setDot = () => canWrite() && setLength(withDot());
export function setTie() {
  const i = canWrite() ? tieHere() : -1;
  if (i < 0) return;
  remember();
  const { again, held, ...plain } = line()[i];
  line()[i] = { ...plain, [tied(line(), i) ? 'again' : 'held']: true };
  state.selected = state.explain = copyAgain();
  state.result = null;
  saveLines();
  stopPlaying();
  redraw();
}

export function write(n, { bar = state.selected } = {}) {
  if (state.view !== 'mine' || finding()) return;
  if (isCopied(bar)) return notify(copiedFrom(bar));
  if (isGiven(bar)) return notify(t(!freeVoices ? 'givenBar' : isRest(bar) ? 'givenRest' : 'givenStart', { bar: barOf(bar) }));
  const [low, high] = rangeAt(bar);
  if (!inRange(n, bar)) {
    notify(t('outOfRange', { note: n.name.replace('#', '♯').replace('b', '♭'), low: low.name, high: high.name }));
    return;
  }
  notify('');
  if (bar !== state.selected && blocked()) {
    const to = ex.canon && myPlaces()[bar];
    dropBlocked();
    if (to) bar = placeAt(cellOf(to), to.voice);
  }
  state.selected = bar;
  state.moment = null;
  keepRoom(true);
  bar = state.selected; // the same place, when bars were added
  remember();
  const told = Boolean($('#mode-help.task'));
  const free = isFree(bar), { voice } = myPlaces()[bar];
  bar = state.selected = state.explain = putNote(n, bar);
  if (mixed && !freeVoices) bar = state.selected = state.explain = restUntil(bar);
  const end = free && endAt(bar);
  state.result = null;
  saveLines();
  stopPlaying();
  sound([bar]);
  // Guided mode waits for Next, so that you can read the explanation first.
  if (inChorale && !guided() && !drill) state.selected = emptyPlaces().find((i) => startOf(i) >= startOf(bar)) ?? emptyPlaces()[0] ?? bar; // chord by chord
  else if (!guided() && !drill && (bar < LAST() || (trio && emptyPlaces().length))) {
    const empty = line().findIndex((note, i) => i > bar && !note);
    const after = free ? myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) >= end) : Math.min(LAST(), bar + 1);
    // At the end of one voice it goes on with the other.
    state.selected = ex.melody && empty > 0 ? empty : trio && (after === bar || places()[after].voice !== places()[bar].voice || isGiven(after)) ? emptyPlaces()[0] ?? after : after;
    takeLength(true);
  }
  redraw();
  score.turnTo(state.selected);
  if (told && narrow.matches) showStaves(); // what to write has made room
  if (guided()) $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// A rest gets the length you chose, or that of the note it replaces. The same rest once more takes it away.
export function writeRest() {
  const { selected } = state;
  if (!canWrite()) return;
  if (isRest(selected) && sizeOf(myPlaces()[selected]) === lengthHere()) return erase();
  notify('');
  remember();
  const end = cellHere() + lengthHere(), { voice } = myPlaces()[selected];
  putNote(REST, selected);
  state.result = null;
  saveLines();
  stopPlaying();
  select(myPlaces().findIndex((slot) => slot.voice === voice && cellOf(slot) >= end), true);
}

export function erase() {
  if (state.view !== 'mine' || finding()) return;
  // After writing a note in practice or test, the selection has already moved on.
  let bar = line()[state.selected] || isRest(state.selected) ? state.selected : state.explain;
  if (!(line()[bar] || isRest(bar)) || isGiven(bar)) return;
  remember();
  bar = putNote(null, bar);
  state.result = null;
  state.selected = state.explain = bar;
  saveLines();
  redraw();
}

export function undo() {
  if (state.view !== 'mine') return;
  while (state.undo.length) {
    const before = state.undo.pop();
    if (before.mode !== mode) continue;
    lines[mode] = before.line;
    rhythms[mode] = before.places;
    if (isOpen) setPiece(before.ex);
    state.selected = state.explain = before.selected;
    state.result = null;
    saveLines();
    redraw();
    return;
  }
}

export function clear() {
  if (!hasOwnNotes()) return;
  remember(); // so that Undo brings it back
  if (isOpen) takePiece(pieceWith(barsNeeded(), false));
  unpack(mode, emptyLine());
  state.selected = state.explain = emptyPlaces()[0] ?? 0;
  state.result = null;
  state.view = 'mine';
  saveLines();
  redraw();
  score.turnTo(state.selected);
}

// Back to the line with the mistakes. Undo brings your repairs back.
export function revert() {
  stopPlaying();
  remember();
  lines[mode] = [...drill.draft];
  rhythms[mode] = drill.slots;
  state.selected = state.explain = Math.min(state.selected, LAST());
  state.result = null;
  saveLines();
  redraw();
}

// A finished drill from the beginning. Your earlier repair is kept until you finish again.
function redo() {
  stopPlaying();
  restart(drill);
  lineWithMistakes();
  Object.assign(state, { paused: null, solved: false, lost: false, result: null, view: 'mine', undo: [], selected: 0, explain: 0, moment: null });
  redraw();
  score.turnTo(0);
}

export function shift(steps) {
  const bar = activeBar();
  // In an empty bar, begin with a third from the cantus, or next to the note before.
  const [low, high] = rangeAt(bar);
  const start = trio ? nearby(bar).step : ex.melody ? (line()[bar - 1] ? line()[bar - 1].step + Math.sign(steps) : ex.home.step) : under(bar).step + (ex.above ? 2 : -2);
  const moved = onStaff(line()[bar] ? line()[bar].step + steps : Math.max(low.step, Math.min(high.step, start)));
  write(moved, { bar });
}

export function alter(sign, relative = false) {
  const bar = activeBar();
  const n = line()[bar];
  if (!n) return;
  const alteration = relative ? Math.max(-1, Math.min(1, n.alter + sign)) : sign;
  if (alteration !== n.alter) write(fromStep(n.step, alteration), { bar });
}

// A letter key means the nearest note with that name.
export function writeLetter(letter) {
  const near = line()[state.selected] ?? (trio ? nearby(state.selected) : null) ?? line()[state.selected - 1] ?? line()[state.selected + 1] ?? (ex.melody ? ex.home : onStaff(under(state.selected).step + (ex.above ? 4 : -4)));
  const options = [2, 3, 4, 5, 6].map((o) => onStaff(note(letter + o).step)).filter((n) => inRange(n, state.selected));
  const distance = (n) => Math.abs(n.step - near.step);
  write(options.reduce((a, b) => (distance(b) < distance(a) ? b : a)));
}

export function writeMidi(midi, fromDevice) {
  const n = inChorale ? harmony.spelled(ex, state.selected, fromMidi(midi, ex.signature)) : fromMidi(midi, ex.signature);
  // On a MIDI keyboard, playing the same note again means "yes, next".
  if (fromDevice && guided() && line()[state.selected]?.midi === midi && !blocked()) return next();
  write(n);
}

// From one of your voices to the next one, in the same bar.
export function selectVoice() {
  const { bar, at, voice } = places()[state.selected];
  const next = ex.own[(ex.own.indexOf(voice) + 1) % ex.own.length];
  select(inChorale ? places().findLastIndex((s) => s.voice === next && (s.bar < bar || (s.bar === bar && s.at <= at))) : places().findIndex((s) => s.bar === bar && s.voice === next));
}

export function next() {
  if (blocked()) return;
  const empty = emptyPlaces();
  if (guided() && !empty.length) return runCheck();
  const later = (i) => ((chosen.piece || isOpen) && trio ? i > state.selected && places()[i].voice === places()[state.selected].voice : trio ? barOf(i) >= barOf(state.selected) : i > state.selected);
  const after = line()[state.selected] || isRest(state.selected) ? empty.find(later) ?? empty[0] : undefined;
  select(after ?? (state.selected + 1) % (LAST() + 1));
}

export function runCheck() {
  if (blocked()) return;
  if (!isEnded()) return endHere();
  const empty = new Set(emptyPlaces().map(barOf));
  if (empty.size) return notify(t('fillFirst', { bars: [...empty].sort((a, b) => a - b).join(', ') }));
  notify('');
  state.result = drill ? { mistakes: drill.mistakesIn(line(), myPlaces()), weak: [] } : check(mine(), line());
  state.showResult = true;
  if (drill && passed()) {
    state.solved = true;
    saveRepair();
  }
  if (!state.result.mistakes.length && !drill?.shown) {
    state.solved = true;
    tick();
  }
  redraw();
  $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// You say where a piece without a cantus firmus ends: at the last bar with a note. There every voice has one long note.
export function endHere() {
  if (blocked()) return;
  const before = pieceNow(), { selected } = state, bars = barsWritten();
  if (bars < shortest()) return notify(t('endTooSoon', { bars: shortest() }));
  remember();
  takePiece(pieceWith(bars, true));
  const empty = emptyPlaces();
  if (empty.length) {
    state.undo.pop();
    const { voice, bar } = places()[empty[0]], missing = [...new Set(empty.map(barOf))].sort((a, b) => a - b).join(', ');
    takePiece(before);
    state.selected = state.explain = Math.max(0, emptyPlaces().find((i) => places()[i].voice === voice && places()[i].bar === bar) ?? selected);
    redraw();
    return notify(t('endFillFirst', { bars: missing }));
  }
  saveLines();
  runCheck();
}
export function goOn() {
  remember();
  takePiece(pieceWith(barsWritten() + 2, false));
  state.result = null;
  state.selected = state.explain = emptyPlaces()[0] ?? 0;
  saveLines();
  redraw();
  score.turnTo(state.selected);
}

function tick() {
  if (chosen.piece || chosen.blank === 'all') {
    const { [mode]: names, cuts } = asStored([mode]);
    if (chosen.piece) finishPart(chosen, names, mode, cuts[mode]);
    else keepMelody(chosen.id, names, mode);
  }
  if (!chosen.next) markPassed(chosen.item ?? ex.id);
  drawPath(chosen);
}

// ------------------------------------------------------------ spot the mistake

export function sayHere() {
  guessBar(drill, state.selected);
  drawAndShowPanel();
}

function sayReason(id) {
  guessReason(drill, id);
  if (openList()) select(state.selected);
  else if (freeVoices && !finding()) select(drill.found.at(-1).bar); // the voice to repair
  else drawAndShowPanel();
}

// When all mistakes of a listed line are known, you see its list beside the score before you correct it.
function openList() {
  if (!drill.list || finding()) return false;
  state.view = 'draft';
  return true;
}

function giveUp() {
  showAll(drill);
  openList();
  select(drill.mistakes[0].bar);
}

function showMistake() {
  const { bar } = showNext(drill);
  const open = openList();
  select(bar);
  if (!open) drawAndShowPanel();
}

Object.assign(act, { select, sound, writeMidi, sayReason, giveUp, showMistake, redo });

export function openFirstEmpty() {
  state.selected = state.explain = emptyPlaces()[0] ?? 0;
  takeLength();
  redraw();
  score.turnTo(state.selected);
}
