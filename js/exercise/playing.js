// What you hear on the exercise page: single notes, and the whole piece from a place on.

import { playNotes, notesFrom, newPlaces } from '../sound.js';
import { stopPlaying, play } from '../player.js';
import { settings } from '../settings.js';
import { $ } from '../page.js';
import { t } from '../content.js';
import { trio, chordOf, shownLine, ex, under, shown, piece, heard, tied, inTwo, inChorale, threeRules, places, state, wholeBar } from './open.js';
import { timeOf, startOf, barStart } from './line.js';
import { drawScore, score } from './picture.js';
import { notify, drawPlay } from './screen.js';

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
      const ties = own ? tracks[voice].map((_, i) => tied(l, from + i)) : inTwo || inChorale ? threeRules.givenTies(shown(), voice) : [];
      return notesFrom(start, own ? tracks[voice].map((_, i) => l[from + i]) : given, tracks[voice], ties, timeOf);
    });
  }
  const [own, given] = ex.above ? ['upper', 'lower'] : ['lower', 'upper'], ties = l.map((_, i) => tied(l, i));
  const sung = (pitch) => notesFrom(start, l.map((n) => n && pitch(n)), places(), ties);
  const plays = ex.swapped ? (voice) => heard.has(voice) : (voice) => state.playVoice !== (voice === 'own' ? given : own);
  return [...(plays('own') ? sung((n) => n) : []), ...(plays('cantus') && ex.cantus ? notesFrom(start, ex.cantus, ex.cantus.map((_, bar) => ({ bar, at: 0, length: 1 }))) : []),
    ...(ex.swapped && plays('swapped') ? sung(ex.move) : [])];
}

// from: the place to begin with. loopFrom: where a loop goes back to.
export function startPlaying(from = 0, loopFrom = from) {
  stopPlaying();
  // The mark that moves along follows the line. In three voices that is the one with the most notes.
  // In imitation it goes to every new note of yours, in whichever voice.
  const track = inTwo || inChorale ? newPlaces(places().length, startOf) : [...places().keys()].filter((i) => !trio || places()[i].voice === (ex.moving < 0 ? ex.own[0] : ex.moving));
  const first = trio ? track.find((i) => startOf(i) >= startOf(from)) : from, start = startOf(first);
  state.playing = first;
  drawPlay();
  notify(t('loading'));
  play({
    chorale: inChorale,
    notes: () => notesOf(start),
    steps: track.filter((i) => i >= first).map((i) => ({ place: i, at: timeOf(places()[i]) - start })),
    show(i) { state.playing = i; drawScore(); score.center(i); },
    end: (ex.end ?? places().at(-1).bar + 1) - start,
    ended: () => ($('#loop').checked ? startPlaying(loopFrom) : stopPlaying()),
    again: () => startPlaying(state.playing, loopFrom),
    loaded: () => notify(''),
    failed: () => notify(t('soundFailed')),
    stopped() { state.playing = null; drawScore(); drawPlay(); },
  });
}

export const playFrom = () => (wholeBar() ? barStart(state.selected) : state.selected);

export const togglePlaying = () => (state.playing === null ? startPlaying() : stopPlaying());
