// The mouse and the finger on the score.

import { interval, pretty } from '../music.js';
import * as three from '../trio.js';
import { lowestOf } from '../imitation.js';
import { stopPlaying } from '../player.js';
import { $ } from '../page.js';
import {
  guided, state, isGiven, inRange, judge, mine, before, trio, chordOf, ex, under, placeName, finding, rangeAt, onStaff, line, isRest, places,
  shownLine, freeVoices,
} from './open.js';
import { forGuided, lineFor, aboutNote } from './line.js';
import { intervalName, moveName, whereTo, inBars, markText } from './parts.js';
import { score } from './picture.js';
import { startPlaying, playFrom, sound, soundMoment } from './playing.js';
import { write, select } from './writing.js';

export const box = $('#score');
const tip = $('#tip');
let drag = null;
let finger = false; // the last press was a finger. In Safari the click itself doesn't say so.
function showTip(event, where) {
  if (!guided() || state.view !== 'mine' || isGiven(where.bar) || !where.onOwnStaff || !where.note || !inRange(where.note, where.bar)) {
    score.hover(0, null);
    tip.hidden = true;
    return;
  }
  const n = forGuided(where.bar, where.note);
  const base = lineFor(where.bar);
  const verdict = judge(mine(), base, where.bar, n), remarks = verdict.weak.filter(aboutNote);
  const from = base[before(where.bar)];
  const lowest = trio ? (freeVoices ? lowestOf : three.bassOf)(chordOf(base.map((old, i) => (i === where.bar ? n : old)), where.bar)) : ex.cantus && under(where.bar);
  const fits = lowest && lowest !== n ? intervalName(interval(lowest, n)) : from ? moveName(from, n) : '';
  score.hover(where.bar, n, !verdict.allowed ? 'bad' : remarks.length ? 'look' : 'good');
  tip.textContent = verdict.allowed
    ? [pretty(n) + (fits && ': ' + fits), ...remarks.map((m) => (m.from !== undefined ? whereTo(m) : inBars(m)) + markText(m).title)].join('\n')
    : `${pretty(n)}: ${markText(verdict.reasons[0]).title}${verdict.reasons[0].bar > where.bar && !trio ? ` (${placeName(where.bar + 1).toLowerCase()})` : ''}`;
  tip.className = !verdict.allowed ? 'bad' : remarks.length ? 'look' : '';
  tip.hidden = false;
  const card = box.parentElement.getBoundingClientRect();
  tip.style.left = Math.min(event.clientX - card.left + 14, card.width - tip.offsetWidth - 8) + 'px';
  tip.style.top = event.clientY - card.top - 6 - tip.offsetHeight + 'px';
}

box.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'mouse') {
    const where = score.locate(event);
    const possible = where.note && inRange(where.note, where.bar);
    // Outside guided mode only a plain grey note follows the mouse.
    if (guided()) showTip(event, where);
    else score.hover(where.bar, where.onOwnStaff && possible && state.view === 'mine' && !finding() && !isGiven(where.bar) ? where.note : null, 'plain');
    return;
  }
  if (!drag) return;
  const steps = Math.round((drag.y - event.clientY) / 12); // 12 pixels of finger for each step
  const step = Math.max(rangeAt(drag.bar)[0].step, Math.min(rangeAt(drag.bar)[1].step, drag.note.step + steps));
  if (step === drag.step) return;
  drag.step = step;
  drag.moved = true;
  score.hover(drag.bar, onStaff(step), 'plain');
});

box.addEventListener('pointerleave', () => {
  score.hover(0, null);
  tip.hidden = true;
});

// Touch: a vertical drag on a note moves it. A tap is handled by "click" below.
box.addEventListener('pointerdown', (event) => {
  finger = event.pointerType === 'touch';
  // Not on the small triangle: Safari hands the click to whatever holds the pointer, and the triangle would never get it.
  if (event.pointerType === 'mouse' || event.target.closest('.play-here') || state.view !== 'mine' || finding()) return;
  const { bar } = score.locate(event);
  const n = isGiven(bar) ? null : line()[bar];
  drag = n ? { bar, note: n, y: event.clientY, step: n.step, moved: false } : null;
  if (drag) box.setPointerCapture(event.pointerId);
});
let justDragged = false;
box.addEventListener('pointerup', () => {
  if (drag?.moved) {
    justDragged = true;
    setTimeout(() => (justDragged = false), 50);
    write(forGuided(drag.bar, onStaff(drag.step)), { bar: drag.bar });
  }
  drag = null;
});
box.addEventListener('pointercancel', () => {
  drag = null;
  score.hover(0, null);
});

box.addEventListener('click', (event) => {
  if (justDragged) return;
  if (event.target.closest('.play-here')) return startPlaying(playFrom());
  const { bar, note: n, onOwnStaff, moment } = score.locate(event);
  state.showResult = false;
  const place = !finger && state.view === 'mine' && !finding() && !isGiven(bar) && onOwnStaff && n && inRange(n, bar);
  if (!place || line()[bar]?.step === n.step) {
    stopPlaying();
    const here = places()[bar], elsewhere = moment && (moment.bar !== here.bar || moment.at !== here.at);
    select(bar, false, elsewhere ? moment : null);
    if (elsewhere) soundMoment();
    else if (shownLine()[bar] || isRest(bar)) sound([bar]);
    return;
  }
  tip.hidden = true;
  write(forGuided(bar, n), { bar });
});
