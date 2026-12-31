// What you hear on the exercise page: single notes, and the whole piece from a place on.

import * as three from '../trio.js';
import { playNotes, notesFrom, newPlaces } from '../sound.js';
import { stopPlaying, play } from '../player.js';
import { settings } from '../settings.js';
import { $ } from '../page.js';
import { t } from '../content.js';
import { trio, chordOf, shownLine, ex, under, shown, piece, heard, tied, freeVoices, inChorale, threeRules, places, state, isEnded, barsWritten } from './open.js';
import { timeOf, startOf, momentHere } from './line.js';
import { drawScore, score } from './picture.js';
import { notify, drawPlay } from './screen.js';

// What sounds in every voice at the moment you clicked on, also the notes that began before it.
export function soundMoment() {
  const { bar, at } = momentHere(), l = shownLine();
  if (trio) return soundChord((freeVoices || inChorale ? threeRules : three).chordAt(shown(), l, bar, at));
  // With one line of yours it is a moment before that line comes in, or a bar of the cantus.
  const own = places().findLastIndex((s) => timeOf(s) <= timeOf({ bar, at }));
  soundChord([l[own], ex.cantus?.[bar]]);
}
function soundChord(chord) {
  stopPlaying();
  playNotes(settings.sound, chord.filter(Boolean).map(({ midi }) => ({ midi, at: 0, length: 1.3 }))).catch(() => notify(t('soundFailed')));
}

// voice: 'both', 'upper' or 'lower'
export function sound(bars, voice = 'both', length = 1.3) {
  stopPlaying(); // also a note that still waits for the instrument to load
  if (trio) {
    const notes = bars.flatMap((i, k) => chordOf(shownLine(), i).filter(Boolean).map(({ midi }) => ({ midi, at: k * length, length })));
    return playNotes(settings.sound, notes).catch(() => notify(t('soundFailed')));
  }
  const [own, given] = ex.above ? ['upper', 'lower'] : ['lower', 'upper'];
  const notes = [];
  const pitch = voice === 'swapped' ? ex.move : (n) => n;
  bars.forEach((bar, k) => {
    const mine = shownLine()[bar];
    if (voice !== given && mine) notes.push({ midi: pitch(mine).midi, at: k * length, length });
    if (ex.cantus && voice !== own) notes.push({ midi: under(bar).midi, at: k * length, length });
  });
  return playNotes(settings.sound, notes).catch(() => notify(t('soundFailed')));
}

// Everything from a moment to the end, in whole notes.
function notesOf(start) {
  const l = shownLine();
  if (trio) {
    const { starts, tracks } = shown();
    return piece().voices.flatMap((given, voice) => {
      if (!heard.has(ex.names[voice])) return [];
      const from = starts[voice], own = from !== undefined;
      const ties = own ? tracks[voice].map((_, i) => tied(l, from + i)) : freeVoices || inChorale ? threeRules.givenTies(shown(), voice) : [];
      return notesFrom(start, own ? tracks[voice].map((_, i) => l[from + i]) : given, tracks[voice], ties, timeOf);
    });
  }
  const [own, given] = ex.above ? ['upper', 'lower'] : ['lower', 'upper'], ties = l.map((_, i) => tied(l, i));
  const sung = (pitch) => notesFrom(start, l.map((n) => n && pitch(n)), places(), ties);
  const plays = ex.swapped ? (voice) => heard.has(voice) : (voice) => state.playVoice !== (voice === 'own' ? given : own);
  return [...(plays('own') ? sung((n) => n) : []), ...(plays('cantus') && ex.cantus ? notesFrom(start, ex.cantus, ex.cantus.map((_, bar) => ({ bar, at: 0, length: 1 }))) : []),
    ...(ex.swapped && plays('swapped') ? sung(ex.move) : [])];
}

// The places that the mark goes to. It follows the line, in three voices the one with the most notes.
// In imitation it goes to every new note of yours, in whichever voice.
const marked = () => (freeVoices || inChorale ? newPlaces(places().length, startOf) : [...places().keys()].filter((i) => !trio || places()[i].voice === (ex.moving < 0 ? ex.own[0] : ex.moving)));
// Where the mark stands at a moment. It also stays on the score after a pause.
export function placeAt(time) {
  const track = marked();
  return track.findLast((i) => startOf(i) <= time) ?? track[0];
}

// from: when to begin, in whole notes from the beginning of the first bar. loopFrom: where a loop goes back to.
export function startPlaying(from = ex.begin ?? 0, loopFrom = from) {
  stopPlaying();
  state.paused = null;
  let now = from;
  pause = () => {
    stopPlaying();
    state.paused = { at: now, loopFrom };
    drawScore();
    drawPlay();
  };
  const track = marked().filter((i) => isEnded() || places()[i].bar < Math.max(from + 1, barsWritten()));
  state.playing = placeAt(from);
  drawPlay();
  notify(t('loading'));
  play({
    chorale: inChorale,
    notes: () => notesOf(from),
    steps: track.filter((i) => startOf(i) >= from).map((i) => ({ place: i, at: startOf(i) - from })),
    show(i) { state.playing = i; now = startOf(i); drawScore(); score.turnTo(i); },
    end: Math.max(from + 1, isEnded() ? ex.end ?? places().at(-1).bar + 1 : barsWritten()) - from,
    ended: () => ($('#loop').checked ? startPlaying(loopFrom) : stopPlaying()),
    again: () => startPlaying(now, loopFrom),
    loaded: () => notify(''),
    failed: () => notify(t('soundFailed')),
    stopped() { state.playing = null; drawScore(); drawPlay(); },
  });
}

export const playFrom = () => timeOf(momentHere() ?? places()[state.selected]);

let pause; // of what plays now
export function togglePlaying() {
  if (state.playing !== null) return pause();
  return state.paused ? startPlaying(state.paused.at, state.paused.loopFrom) : startPlaying();
}
// The next play begins at the beginning again.
export function stopAll() {
  stopPlaying();
  state.paused = null;
  drawScore();
  drawPlay();
}
