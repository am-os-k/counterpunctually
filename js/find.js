// "Find the dissonances": a whole line by an old teacher against the cantus firmus, and you look for every note that clashes.
// A page lists its lines as "find": [{ exercise, ask, why }]. The notes and the answers come from the exercise itself.

import { note, interval } from './music.js';
import { isTie } from './shorter.js';
import { pieceOf } from './listen.js';

const LETTERS = { 1: 'w', 0.5: 'h', 0.25: 'q' };

// The exercise with its answer, as js/lesson.js shows real music: { signature, voices, bars, all, entering }.
// all: where the line is dissonant with the cantus firmus. entering: whose note it is. In fourth species there is none, because there the
// cantus firmus brings the clash and the line holds on, so a click on either of them is right.
export function dissonancesIn(e) {
  const { voices, moving, species, signature } = pieceOf(e);
  const line = voices[moving], given = voices[1 - moving];
  const isHeld = (i) => species === 4 && Boolean(line.notes[i]) && isTie(line.slots, line.notes, i);
  const written = voices.map(({ slots, notes }, v) => given.slots.map((_, bar) => {
    const here = [...slots.keys()].filter((i) => slots[i].bar === bar);
    const late = slots[here[0]].at; // the line can come in after a rest
    return [...(late ? [`r:${LETTERS[late]}`] : []), ...here.map((i) => `${notes[i].name}:${LETTERS[slots[i].length]}${v === moving && isHeld(i + 1) ? '~' : ''}`)].join(' ');
  }).join(' | '));
  const all = line.slots.flatMap(({ bar, at }, i) => {
    const [low, high] = [given.notes[bar], line.notes[i]].sort((a, b) => a.midi - b.midi);
    return interval(low, high).kind === 'dissonant' ? [String(1 + bar + at)] : [];
  });
  const names = ['upper', 'lower'];
  return {
    signature, voices: { upper: written[0], lower: written[1] }, bars: given.slots.length, all,
    entering: species === 4 ? undefined : Object.fromEntries(all.map((place) => [place, names[moving]])),
  };
}
