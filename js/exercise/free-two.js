// The panel for a note in two voices that are both yours. With three or four of them it is the one in more.js. The rules are in js/free.js.

import { pretty, interval } from '../music.js';
import { motion } from '../species1.js';
import { el } from '../page.js';
import { t, words } from '../content.js';
import { shownLine, places, openTest, chordOf, barOf, check, shown, guided, state, tied, before } from './open.js';
import { intervalName, whyBlocked, markBox, withArticle, moveName, moveText, remarksHere } from './parts.js';

export function freeParts(i, heading, back) {
  const l = shownLine(), n = l[i], { voice, bar, at } = places()[i], from = l[before(i)];
  if (openTest()) return [heading(pretty(n)), el('p', '', t('hiddenTest'))];
  const other = chordOf(l, i)[1 - voice], iv = other && interval(other, n);
  const inside = iv?.kind === 'dissonant' && (at || tied(l, i));
  const earlier = from && !at && other ? chordOf(l, before(i))[1 - voice] : null;
  const how = earlier && other !== earlier ? words.motion[motion(earlier, other, from, n)] : null;
  const pair = other ? t(n.midi > other.midi ? 'above' : n.midi < other.midi ? 'below' : 'same', { note: pretty(n), cantus: pretty(other) }) : pretty(n);
  const parts = [el('div', 'chips', heading(pair), iv && el('span', inside ? 'passing' : iv.kind, intervalName(iv)),
    how ? el('span', '', t('motionFrom', { motion: how.name.toLowerCase(), from: barOf(before(i)) })) : from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l), here = (m) => m.places?.includes(i) && places()[m.bar]?.bar === bar;
  const mistakes = guided() || state.result ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    if (iv) parts.push(el('p', '', t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] }), inside ? ' ' + words.place[tied(l, i) ? 'suspension' : 'passing'] : ''));
    if (from && !tied(l, i)) parts.push(el('p', '', how ? how.text + ' ' : '', moveText(from, n, i)));
  }
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}
