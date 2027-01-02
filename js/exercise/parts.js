// The pieces that the panel is made of, the same for every kind of exercise: intervals and moves in words, and a box for each mistake
// or remark.

import { pretty, interval } from '../music.js';
import * as harmony from '../harmony.js';
import * as melody from '../melody.js';
import { fill, el } from '../page.js';
import { textOfMark, withArticle, intervalName, listed, lineWords, chordWords } from '../marktext.js';
import { words, ui, t, ruleLink, onward } from '../content.js';
import { places, state, isGiven, ex, trio, voiceNames, barOf, guided, chosen, mode, blocked, several, isOpen } from './open.js';

export { withArticle, intervalName, listed, lineWords, chordWords };
// A line by an old teacher, or one with mistakes, isn't yours: then it is called by its place.
const lineName = (i, voice = places()[i]?.voice) => isOpen ? t('lineOf', { voice: voiceNames[voice] }) : state.view === 'mine' && (i === null || !isGiven(i)) ? t('lineYours') : !ex.cantus ? t('lineAlone') : t('lineOf', { voice: trio ? voiceNames[voice] : ex.above ? ui.voiceNames[0] : ui.voiceNames[2] });
export const markText = (m) => textOfMark(m, { ex, line: lineName(m.bar, m.voices?.[0]), isOpen, voiceNames });

// Where a mistake between two notes or two bars is.
export const whereTo = (m) => (barOf(m.from) === barOf(m.bar) ? t('moveInside', { bar: barOf(m.bar) }) : t('moveInto', { from: barOf(m.from), to: barOf(m.bar) }));

// The bars that a remark on the shape of the line is about: "Bars 9 to 11: "
export function inBars(m) {
  const bars = [...new Set((m.bars ?? []).map(barOf))].sort((a, b) => a - b);
  if (bars.length < 2) return '';
  const inRow = bars.length > 2 && bars.at(-1) - bars[0] === bars.length - 1;
  return inRow ? t('barsTo', { from: bars[0], to: bars.at(-1) }) : t('barsAnd', { bars: listed(bars) });
}

export function markBox(m, level) {
  const { title, why, source } = markText(m);
  const where = m.from !== undefined ? whereTo(m) : level === 'weak' && guided() ? inBars(m) : '';
  const rule = ruleLink(m.id, chosen);
  return el('div', 'mark ' + level, el('strong', '', where + title), el('p', '', why, rule && ' ', rule ?? ''), source ? el('p', 'source', source) : '');
}

// Guided mode names a remark with every note it is about, also when it comes from the notes after it. Elsewhere it stands
// in one bar, and in practice it waits for Check.
export function remarksHere({ weak }, i, here) {
  if (state.view !== 'mine' || state.result) return weak.filter(here);
  return guided() ? weak.filter((m) => melody.isAbout(m, i)) : mode === 'practice' ? [] : weak.filter(here);
}

// Guided mode: why the note in this bar can't stay, or null.
export function whyBlocked(i) {
  const why = state.view === 'mine' && i === state.selected ? blocked() : null;
  if (!why) return null;
  const when = (k) => places()[k].bar + places()[k].at;
  // A cross relation with a note of the cantus is about this note alone, so there is nothing to delete in the next bar.
  const onlyNext = why.every((m) => !(m.own?.every((k) => k === i)) && (trio && several ? when(m.bar) > when(i) + (places()[i].length < 1 ? 0 : 0.5) : barOf(m.bar) === barOf(i) + (several ? 0 : 1) && m.bar !== i));
  return [el('p', 'bad', onlyNext ? t(several ? 'clashNextNote' : 'clashNext', { next: barOf(i) + 1 }) : t('blocked')), ...why.map((m) => markBox(m, 'mistake'))];
}

// "up a third"
export const moveName = (from, to) => (from.midi === to.midi ? t('moveSame') : t(to.midi > from.midi ? 'moveUp' : 'moveDown', { aLeap: withArticle(intervalName(interval(from, to))) }));


export function moveText(from, to, i) {
  const leap = interval(from, to);
  const key = from.midi === to.midi ? 'same' : leap.number <= 2 ? 'step' : leap.number <= 4 ? 'smallLeap' : 'bigLeap';
  return fill(words.line[key], { aLeap: withArticle(words.number[leap.number]), ...lineWords(lineName(i)) });
}

// What comes after this exercise: the button itself stands beside Options, in every view. The rest is for the panel.
export const isMain = (part) => part.matches('a.main');
export const isMore = (part) => part.matches('a.more'); // "One more", which stands beside it
export function farewell() {
  const rest = onward(chosen).filter((part) => !isMain(part) && !isMore(part));
  return rest.length ? [el('div', 'onward', ...rest)] : [];
}
