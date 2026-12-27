// Two voices that can be swapped, on the screen: what the panel has beside the rest is in two.js. The rules are in js/swap.js.

import { fromStep } from '../music.js';
import { swapPicture } from '../swap.js';
import { t } from '../content.js';
import { ex, rangeAt, sideways, places, tied } from './open.js';
import { labelOf } from './line.js';

// Your line, the cantus firmus in the middle, and your line again where it stands after the swap.
export function swapped(l, hidden, marks) {
  const usual = (ex.answer ?? rangeAt(0).slice(-1).concat(ex.cantus.map((n) => fromStep(n.step + (ex.above ? 2 : -2))))).filter(Boolean);
  const range = rangeAt(0).map((n) => n.step), used = [...usual, ...l.filter(Boolean)].map((n) => n.step);
  const room = sideways.matches ? [Math.min(...used), Math.max(...used)] : range;
  return swapPicture(ex, {
    line: l, slots: places(), ties: l.map((_, i) => tied(l, i)), usual, close: sideways.matches,
    own: { clef: ex.clefs.line, low: range[0], high: range[1], room },
    labelOf: (i, n) => (hidden ? null : labelOf(i, n)),
    wrong: (i) => marks.some((m) => m.level === 'mistake' && m.bar === i && isSwapMark(m)),
    red: (i) => marks.some((m) => m.bar === i && /(Perfect|Beats)$/.test(m.id)),
  });
}
const isSwapMark = (m) => m.id.startsWith('swap') || /(Perfect|Beats)$/.test(m.id);

// What you write when the voices can be swapped, and where it begins. On a phone held sideways it stands in the panel, beside the score.
export const swapTask = () => t('swapTask') + ' ' + t(ex.enters === 2 ? 'swapEntersSecond' : 'swapEntersThird');
