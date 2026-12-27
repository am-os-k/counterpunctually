// Two voices, in all five species, on the screen. The rules are in js/species1.js, js/shorter.js and js/florid.js.

import { pretty, interval } from '../music.js';
import { motion, isRaisedLeadingNote } from '../species1.js';
import { el } from '../page.js';
import { t, words } from '../content.js';
import { shownLine, places, under, openTest, ex, barOf, check, shown, guided, state, mixed, tied, LAST } from './open.js';
import { labelOf } from './line.js';
import { intervalName, whyBlocked, markBox, withArticle, moveText, remarksHere } from './parts.js';

// The panel for one note against the cantus firmus in two voices: the interval, how it moved there and what it can do there.
export function twoParts(i, heading, back) {
  const l = shownLine(), n = l[i], slots = places();
  const onTop = Math.sign(n.midi - under(i).midi);
  const pair = t(onTop > 0 ? 'above' : onTop < 0 ? 'below' : 'same', { note: pretty(n), cantus: pretty(under(i)) });
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];

  const iv = interval(under(i), n);
  const from = l[i - 1];
  const how = from && !slots[i].at ? words.motion[motion(under(i - 1), under(i), from, n)] : null;
  const crossed = onTop && onTop > 0 !== ex.above;
  const parts = [];
  parts.push(el('div', 'chips', heading(pair), el('span', labelOf(i, n).kind, intervalName(iv)), crossed ? el('span', '', t('voicesCross')) : null, ex.swapped ? el('span', labelOf(i, ex.move(n)).kind, t('swappedInterval', { interval: intervalName(interval(under(i), ex.move(n))) })) : null, how && el('span', '', t('motionFrom', { motion: how.name.toLowerCase(), from: barOf(i - 1) }))));

  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));

  if (!mistakes.length) {
    const mayLeap = slots[i].at === 0.25 && from?.step - n.step === 1; // a cambiata can begin here
    const inside = mixed ? insideMixed(i, iv, from, n) : ex.species === 4 && (slots[i].at === 0 ? tied(l, i) : iv.kind !== 'dissonant')
      ? (slots[i].at ? 'canBeHeld' : iv.kind === 'dissonant' ? 'suspension' : 'heldConsonance') : ex.species === 3 && slots[i].at ? (iv.kind !== 'dissonant' ? 'free' : mayLeap ? 'cambiata' : 'passing3') : slots[i].at ? (iv.kind === 'dissonant' ? 'passing' : 'second') : ex.species === 2 && i === LAST() - 2 && iv.simple === 5 ? 'closeFifth' : iv.kind + 'Inside';
    const place = i === slots.findIndex((s) => !s.rest) ? 'first' : i === LAST() ? 'last' : i === LAST() - 1 ? (onTop >= 0 ? 'beforeLastAbove' : 'beforeLastBelow') : inside;
    const sentences = [t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] })];
    const fits = !marks.mistakes.some(here); // in practice mode, praise only what is right
    if (fits && words.place[place]) sentences.push(words.place[place]);
    if (fits && i === LAST() - 1 && isRaisedLeadingNote(ex, n)) sentences.push(words.place.raised);
    parts.push(el('p', '', sentences.join(' ')));
    if (from && !tied(l, i)) parts.push(el('p', '', how ? how.text + ' ' : '', fits ? moveText(from, n, i) : ''));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}

// What a note can do inside the line, when its length is up to you.
function insideMixed(i, iv, from, n) {
  const { at, length } = places()[i], dissonant = iv.kind === 'dissonant';
  if (tied(shownLine(), i)) return dissonant ? 'suspension5' : 'heldConsonance';
  if (!at) return iv.kind + 'Inside';
  if (dissonant) return length === 0.125 ? 'eighth' : at === 0.25 && from.step - n.step === 1 ? 'cambiata' : 'passing3';
  return at === 0.5 && length === 0.5 ? 'canBeHeld' : 'free';
}
