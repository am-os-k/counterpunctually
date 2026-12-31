// The pieces that the panel is made of, the same for every kind of exercise: intervals and moves in words, and a box for each mistake
// or remark.

import { pretty, interval } from '../music.js';
import { raises } from '../species1.js';
import * as harmony from '../harmony.js';
import * as melody from '../melody.js';
import { fill, el } from '../page.js';
import { words, ui, t, ruleSource, ruleLink, onward } from '../content.js';
import { places, state, isGiven, ex, trio, voiceNames, barOf, guided, chosen, mode, blocked, several, isOpen } from './open.js';

// "an augmented fourth", "an octave", but "a unison"
export const withArticle = (text) => (/^(aug|oct|ele)/.test(text) ? 'an ' : 'a ') + text;
// Between tune and bass it can be more than a twelfth. Then only what is left without the octaves counts.
export const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number] ?? words.number[iv.simple === 1 ? 8 : iv.simple]}`;
// "first, second and fourth"
export const listed = (names) => [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(ui.and);
// A line by an old teacher, or one with mistakes, isn't yours: then it is called by its place.
const lineName = (i, voice = places()[i]?.voice) => isOpen ? t('lineOf', { voice: voiceNames[voice] }) : state.view === 'mine' && (i === null || !isGiven(i)) ? t('lineYours') : !ex.cantus ? t('lineAlone') : t('lineOf', { voice: trio ? voiceNames[voice] : ex.above ? ui.voiceNames[0] : ui.voiceNames[2] });
export const lineWords = (line) => ({ line, Line: line[0].toUpperCase() + line.slice(1) });
export const markText = (m) => {
  const values = m.home ? { home: pretty(m.home) } : m.interval ? { interval: m.id === 'sameInterval' ? words.number[m.interval.number] : intervalName(m.interval) } : {};
  if (m.voices) values.voices = listed(m.voices.map((v) => voiceNames[v]));
  if (m.chord) Object.assign(values, chordWords(m.chord));
  if (m.n) values.note = pretty(m.n);
  if (m.sounds) values.notes = listed([...new Set(m.sounds.map(pretty))]);
  if (m.asked) values.asked = pretty(m.asked);
  if (m.number) values.number = words.number[m.number];
  if (values.interval) values.anInterval = withArticle(values.interval);
  if (m.wanted) values.wanted = [...m.wanted].join(ui.or);
  if (m.count !== undefined) values.count = m.count;
  if (m.first) Object.assign(values, { first: pretty(m.first), then: pretty(m.then) });
  Object.assign(values, lineWords(lineName(m.bar, m.voices?.[0])));
  const id = ex.melody && m.id === 'octaveDown' ? 'octaveDownMelody' : ex.signature && /^foreignNote/.test(m.id) ? 'foreignNoteInKey' : ex.imitation && ex.names.length > 2 && words.marks[m.id + 'Many'] ? m.id + 'Many' : m.id; // with more than two voices it says which ones
  const { title, why } = words.marks[id];
  const hint = /^close/.test(m.id) && raises(ex) ? ' ' + words.raiseHint : '';
  const all = fill(why, values) + hint;
  return { title: fill(title, values), why: isOpen ? all.replace(/the cantus( firmus)?/g, t('otherVoice')) : all, source: ruleSource(id) };
};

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

// "♯6", "6 and 5"
const signOf = ({ number, alter, alone }) => ({ 1: '♯', 0: '♮', '-1': '♭' }[alter] ?? '') + (alone ? '' : number);
export const chordWords = ({ bass, word, notes }) => ({ bass: pretty(bass), figure: listed(harmony.figuresIn(word).map(signOf)), notes: listed(notes.map(({ n }) => pretty(n))) });

export function moveText(from, to, i) {
  const leap = interval(from, to);
  const key = from.midi === to.midi ? 'same' : leap.number <= 2 ? 'step' : leap.number <= 4 ? 'smallLeap' : 'bigLeap';
  return fill(words.line[key], { aLeap: withArticle(words.number[leap.number]), ...lineWords(lineName(i)) });
}

// What comes after this exercise: the button itself stands beside Options, in every view. The rest is for the panel.
export const isMain = (part) => part.matches('a.main');
export function farewell() {
  const rest = onward(chosen).filter((part) => !isMain(part));
  return rest.length ? [el('div', 'onward', ...rest)] : [];
}
