// Three and four voices, in all five species, on the screen. The rules are in js/trio.js and the files it names.

import { pretty, interval } from '../music.js';
import * as three from '../trio.js';
import * as three4 from '../trio4.js';
import * as three5 from '../trio5.js';
import * as melody from '../melody.js';
import { el, fill } from '../page.js';
import { t, words } from '../content.js';
import {
  isOpen, isEnded, shown, barOf, ex, rangeAt, inFour, sideways, places, shownLine, before, openTest, chordOf, check, guided, state, trio, tied, threeRules,
} from './open.js';
import { intervalName, moveName, whyBlocked, markBox, moveText, remarksHere } from './parts.js';

// The staves for three or four voices. Under each voice but the last stands its interval with the lowest voice, as Fux prints it.
export function trioPicture(l, hidden, marks) {
  const { starts, tracks } = shown();
  const here = (m, bar, voice) => barOf(m.bar) === bar + 1 && m.voices?.includes(voice);
  return {
    staves: ex.voices.map((given, voice) => {
      const from = starts[voice] ?? -1;
      const notes = from < 0 ? given : l.slice(from, from + tracks[voice].length);
      const offered = from < 0 ? given : rangeAt(from);
      const usual = given ?? (isOpen && ex.names.length === 2 ? [ex.home, ...notes.filter(Boolean)] : offered); // without an answer, what is on offer
      const steps = usual.map((n) => n.step);
      const clef = melody.bestClef(usual);
      const [low, high] = [Math.min(...offered.map((n) => n.step)), Math.max(...offered.map((n) => n.step))];
      // Four staves, or three sideways on a phone, stand closer together, with room for Fux's own notes and yours.
      const used = [...steps, ...notes.filter(Boolean).map((n) => n.step)];
      const room = inFour || sideways.matches ? [Math.min(...used), Math.max(...used)] : [low, high];
      return { notes, slots: tracks[voice], clef, low, high, room, ...(from >= 0 && { from }) };
    }),
    // Sideways four staves would get too small to read with the intervals between them. The panel names them too.
    rows: hidden || (inFour && sideways.matches) ? [] : three.rowsOf(tracks, ex.moving, (bar, at) => three.chordAt(shown(), l, bar, at),
      (voice, bar) => marks.some((m) => /Parallel|Hidden|[pP]erfect|Beats/.test(m.id) && here(m, bar, voice) && m.voices.includes(ex.names.length - 1)),
      (voice, bar, at) => marks.some((m) => /[fF]ourth|[dD]issonance|Clash|Pass|Resolve|[hH]eld4|prepared4|resolution[45]|Seventh/.test(m.id) && here(m, bar, voice) && places()[m.bar].at === at)),
  };
}

// The panel for one note in three or four voices: the chord it helps to make, and what the marks say.
export function trioParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)], { bar, at, voice } = places()[i];
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];
  const chord = chordOf(l, i), bass = three.bassOf(chord);
  const full = chord.every(Boolean);
  const chips = !bass ? [] : bass === n ? chord.filter((other, v) => other && v !== voice).map((other) => interval(n, other)) : [interval(bass, n)];
  const parts = [el('div', 'chips', heading(bass && bass !== n ? t('above', { note: pretty(n), cantus: pretty(bass) }) : pretty(n)),
    ...chips.map((iv) => el('span', iv.kind, intervalName(iv))), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.places?.includes(i) && barOf(m.bar) === bar + 1;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const notes = [...new Set([...chord].reverse().filter(Boolean).map(pretty))].join(', ');
    const place = bar === 0 ? 'trioFirst' : !isEnded() ? null : bar === ex.cantus.length - 1 ? 'trioLast' : bar === ex.cantus.length - 2 ? 'trioClose' : null;
    const special = ex.moving < 0 || !full ? null : trio === 5 && voice === ex.moving ? mixedPlace(l, i, chord, from) : ex.trio === 4 && voice === ex.moving ? heldPlace(l, i, chord) : bar === ex.cantus.length - 2 && tied(l, three.placeOf(shown(), ex.moving, bar)) && !at ? 'trioSuspension' : voice === ex.moving && at && threeRules.isPassing(ex, bar, chord, at) ? (ex.trio === 2 ? 'trioPassing' : at === 0.25 && from?.step - n.step === 1 ? 'trio3Cambiata' : 'trio3Passing') : null;
    parts.push(el('p', '', special ? words.place[special] : full ? fill(words.chord[three.chordKind(chord)], { notes }) : words.chord.open, full && !special && place ? ' ' + words.place[place] : ''));
    if (from && !tied(l, i)) parts.push(el('p', '', moveText(from, n, i)));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// The note that is held, or could be, in fourth species.
function heldPlace(l, i, chord) {
  const { bar, at } = places()[i];
  if (!at) return !tied(l, i) ? null : three4.isSuspended(ex, bar, chord) ? 'trioSuspension' : 'heldConsonance';
  return !three4.isPassing(ex, bar, chord, at) ? null : three4.isFourth(ex, bar, chord, at) ? 'trio4Fourth' : 'trioPassing';
}

// The same in fifth species, where all kinds of notes come together.
function mixedPlace(l, i, chord, from) {
  const { bar, at, length } = places()[i], last = ex.cantus.length - 1;
  if (tied(l, i)) return at || bar === last ? null : three5.isSuspended(ex, bar, chord) ? 'suspension5' : 'heldConsonance';
  if (!three5.isPassing(ex, bar, chord, at)) return null;
  return length === 0.125 ? 'trio5Eighth' : at === 0.25 && from?.step - l[i].step === 1 ? 'trio3Cambiata' : 'trio3Passing';
}
