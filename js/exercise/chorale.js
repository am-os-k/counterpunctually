// A chorale over a bass, on the screen. The rules are in js/harmony.js.

import { pretty, interval } from '../music.js';
import * as harmony from '../harmony.js';
import * as melody from '../melody.js';
import { fill, el } from '../page.js';
import { words, t } from '../content.js';
import { shown, ex, rangeAt, shownLine, before, openTest, chordOf, places, guided, check, state, tied } from './open.js';
import { chordWords, listed, intervalName, moveName, whyBlocked, markBox, moveText, remarksHere } from './parts.js';

// The four staves of a chorale, with Bach's figures under the bass. When you write only a bass, the middle voices stay away
// until you look at Bach's.
export function choralePicture(l) {
  const { starts, tracks, voices } = shown();
  return {
    clock: ex, figures: ex.figured, pause: true, rows: [],
    staves: voices.flatMap((bach, voice) => {
      if (!tracks[voice].length) return [];
      const from = starts[voice], own = from !== undefined;
      const notes = own ? l.slice(from, from + tracks[voice].length) : bach;
      const steps = [...bach, ...notes.filter(Boolean)].map((n) => n.step), offered = own ? rangeAt(from).map((n) => n.step) : steps;
      return { notes, slots: tracks[voice], clef: melody.bestClef(bach), low: Math.min(...offered), high: Math.max(...offered), room: [Math.min(...steps), Math.max(...steps)],
        ...(own ? { from } : { ties: harmony.givenTies(shown(), voice) }) };
    }),
  };
}
// What the figure at this place asks for.
export function askedFor(i) {
  if (ex.free) return chosenChord(i);
  const beat = harmony.beatOf(shown(), i), { chord } = beat, figures = harmony.figuresIn(chord.word);
  const stays = ex.beats[ex.beats.indexOf(beat) - 1]?.chord === chord;
  const key = stays ? 'stays' : !figures.length ? 'plain' : figures.length === 1 && figures[0].alone ? 'sign' : chord.sixth ? 'sixth' : 'others';
  return [fill(words.asked[key], chordWords(chord)), ...tenseWords(chord)].join(' ');
}
// Which note of the chord is the dissonance, and where it goes.
const tenseWords = (chord) => [
  ...chord.tense.map((number) => fill(words.asked[harmony.HELD.includes(number) ? 'held' : 'tense'], { note: pretty(chord.notes.find((c) => c.number === number).n) })),
  ...(chord.notes.some(({ number }) => number === 2) ? [words.asked.tenseBass] : []),
];

// Without figures: the chord that you have chosen, or the ones that fit the tune and the bass.
function chosenChord(i) {
  const now = shown(), line = shownLine(), { bar, at } = now.slots[i], notes = harmony.chordAt(now, line, bar, at);
  const chord = notes.every(Boolean) ? harmony.readChord(notes) : null, named = ({ root, kind }) => fill(words.asked[kind], { root: pretty(root) });
  if (chord?.kind) {
    const heard = [fill(words.asked.is, { notes: listed(chord.notes.map(({ n }) => pretty(n))), chord: chord.kind === 'held' ? words.asked.heldChord : named(chord) })];
    return [...heard, ...tenseWords(chord)].join(' ');
  }
  const [tune, , , bass] = harmony.outerAt(now, line, i), fits = harmony.possible(now, i, line);
  if (!tune) return '';
  return fill(words.asked[!bass ? 'alone' : fits.length ? 'both' : 'neither'], { tune: pretty(tune), ...(bass && { bass: pretty(bass) }), chords: listed(fits.map(named)) });
}

// The panel for one note in a chorale: what the figure asks for, and what the marks say.
export function choraleParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)];
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];
  // A note is named by its distance to the bass, and the bass by its distance to the tune.
  const now = shown(), [tune, , , bass] = chordOf(l, i), low = places()[i].voice === 3, other = low ? tune : bass;
  const onBeat = harmony.beatOf(now, i).start === harmony.cellAt(now, i);
  const parts = [el('div', 'chips', heading(other ? t(low ? 'below' : 'above', { note: pretty(n), cantus: pretty(other) }) : pretty(n)), other ? el('span', '', intervalName(interval(...(low ? [n, other] : [other, n])))) : '', from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...(guided() ? [el('p', '', askedFor(i))] : []), ...why];

  const marks = check(now, l);
  const here = (m) => (m.into ?? m.places).includes(i);
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  if (guided() || state.view !== 'mine' || state.result) parts.push(el('p', '', onBeat ? askedFor(i) : words.asked.between));
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (from && !tied(l, i) && !marks.mistakes.some(here)) parts.push(el('p', '', moveText(from, n, i)));
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}
