// A melody by itself, on the screen. Its rules are in js/melody.js.

import { pretty } from '../music.js';
import { el } from '../page.js';
import { t, lessons } from '../content.js';
import { shownLine, openTest, isGiven, check, shown, guided, state, LAST } from './open.js';
import { moveName, whyBlocked, markBox, moveText, remarksHere } from './parts.js';

// The panel for one bar of a melody by itself.
export function melodyParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[i - 1];
  if (openTest()) return [heading(pretty(n)), el('p', '', t(isGiven(i) ? 'givenNote' : 'hiddenTestMelody'))];
  const parts = [el('div', 'chips', heading(pretty(n)), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const place = { 0: 'first', [LAST() - 1]: 'beforeLast', [LAST()]: 'last' }[i];
    parts.push(el('p', '', [isGiven(i) && t('givenNote'), place && lessons.place[place], from && moveText(from, n, i)].filter(Boolean).join(' ')));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}
