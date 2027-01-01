// A mark of a checker in words: its title, why, and whose rule it is. For the exercises and for the mixed review.

import { pretty } from './music.js';
import { raises } from './species1.js';
import * as harmony from './harmony.js';
import { fill } from './page.js';
import { words, ui, t, ruleSource } from './content.js';

// "an augmented fourth", "an octave", but "a unison"
export const withArticle = (text) => (/^(aug|oct|ele)/.test(text) ? 'an ' : 'a ') + text;
// Between tune and bass it can be more than a twelfth. Then only what is left without the octaves counts.
export const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number] ?? words.number[iv.simple === 1 ? 8 : iv.simple]}`;
// "first, second and fourth"
export const listed = (names) => [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(ui.and);
export const lineWords = (line) => ({ line, Line: line[0].toUpperCase() + line.slice(1) });
// "♯6", "6 and 5"
const signOf = ({ number, alter, alone }) => ({ 1: '♯', 0: '♮', '-1': '♭' }[alter] ?? '') + (alone ? '' : number);
export const chordWords = ({ bass, word, notes }) => ({ bass: pretty(bass), figure: listed(harmony.figuresIn(word).map(signOf)), notes: listed(notes.map(({ n }) => pretty(n))) });

// ex: the exercise. line: what the line with the mark is called. isOpen: a piece without a cantus firmus.
export function textOfMark(m, { ex, line, isOpen = false, voiceNames = ui.voiceNames }) {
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
  Object.assign(values, lineWords(line));
  const id = ex.melody && m.id === 'octaveDown' ? 'octaveDownMelody' : ex.signature && /^foreignNote/.test(m.id) ? 'foreignNoteInKey' : ex.imitation && ex.names.length > 2 && words.marks[m.id + 'Many'] ? m.id + 'Many' : m.id; // with more than two voices it says which ones
  const { title, why } = words.marks[id];
  // Only where a semitone up is all that is missing: a minor sixth above, or a major third below.
  const short = /^closeAbove2?$/.test(m.id) ? m.interval.simple === 6 && m.interval.quality === 'm' : /^closeBelow2?$/.test(m.id) && m.interval.simple === 3 && m.interval.quality === 'M';
  const hint = short && raises(ex) ? ' ' + words.raiseHint : '';
  const all = fill(why, values) + hint;
  return { title: fill(title, values), why: isOpen ? all.replace(/the cantus( firmus)?/g, t('otherVoice')) : all, source: ruleSource(id) };
}
