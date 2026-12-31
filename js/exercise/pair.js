// Imitation and fugues in two voices, on the screen. The rules are in js/imitation.js and js/fugue.js.

import { pretty, interval } from '../music.js';
import * as imitation from '../imitation.js';
import { CLOSES, entriesIn, closesIn } from '../fugue.js';
import * as melody from '../melody.js';
import { cellOf } from '../rhythm.js';
import { el } from '../page.js';
import { t, words, ui } from '../content.js';
import { shown, ex, rangeAt, places, voiceNames, shownLine, before, openTest, isGiven, isCopied, under, check, guided, state, tied } from './open.js';
import { withArticle, lineWords, listed, intervalName, moveName, whyBlocked, markBox, moveText, remarksHere } from './parts.js';

// The two staves of an imitation, with the intervals between them.
export function pairPicture(l, hidden, marks, copy) {
  const now = shown();
  return {
    staves: ex.names.map((_, voice) => {
      const from = now.starts[voice], own = from !== undefined;
      const notes = own ? l.slice(from, from + now.tracks[voice].length) : ex.voices[voice];
      const usual = own ? rangeAt(from) : notes.filter(Boolean), steps = usual.map((n) => n.step);
      const answer = (own ? ex.answer?.slice(ex.starts[voice], ex.starts[voice] + ex.tracks[voice].length) : notes)?.filter(Boolean);
      return { notes, slots: now.tracks[voice], clef: melody.bestClef(answer), low: Math.min(...steps), high: Math.max(...steps),
        ...(own ? { from } : { ties: imitation.givenTies(ex, voice), classes: notes.map((_, i) => (copy?.given[voice].includes(i) ? 'copy' : '')) }) };
    }),
    rows: hidden ? [] : imitation.rowsOf(now, l, (cell, kind = /Clash|Resolve|Unprepared|Parallel|Hidden|End|Close/) => marks.some((m) => kind.test(m.id) && cellOf(places()[m.bar]) === cell)),
  };
}

// What the exercise asks, with what the old teacher did.
const followAt = (iv, above) => (iv.semitones === 0 ? t('atUnison') : t(above ? 'atAbove' : 'atBelow', { number: withArticle(words.number[iv.number]) }));
const barsLong = (cells) => t(cells === 8 ? 'oneBar' : cells % 8 ? 'someBarsHalf' : 'someBars', { count: Math.floor(cells / 8) });
export function imitationTask() {
  if (ex.plan) return fugueTask();
  if (ex.canon) return canonTask();
  const { interval: iv, above, delay, kind } = imitation.imitationIn(ex, ex.sung);
  const values = { by: ex.answerBy, lead: voiceNames[ex.lead], follow: voiceNames[1 - ex.lead], need: ex.aim, at: followAt(iv, above), after: barsLong(delay) };
  return t(ex.own.length > 1 ? 'imitationBoth' : 'imitationOne', values) + (kind === 'inverted' ? ' ' + t('imitationInverted', values) : '');
}
// What the checker recognises in the line: how the second voice follows the first.
export function recognised(l) {
  if (ex.plan) return fugueHeard(l);
  if (ex.canon) return '';
  const found = imitation.imitationIn(shown(), imitation.sungIn(shown(), l));
  if (!found || found.count < 2) return '';
  const values = { follow: voiceNames[1 - ex.lead], at: followAt(found.interval, found.above), after: barsLong(found.delay), count: found.count, kind: ui.imitationKinds[found.kind] };
  return t(found.count < ex.aim && !found.why ? 'copySoFar' : 'copyFound', values) + (found.count >= imitation.LEAST ? ' ' + t(found.strict ? 'copyStrict' : 'copyFree') : '');
}

// In a canon you write the voice that leads, and the other one copies it by itself.
const canonValues = () => {
  const { interval: iv, above, delay } = imitation.imitationIn(ex, ex.sung);
  return { lead: voiceNames[ex.lead], follow: voiceNames[1 - ex.lead], at: followAt(iv, above), after: barsLong(delay) };
};
export function canonTask() {
  const { free, from, to } = ex.canon, barAt = (cell) => cell / 8 + 1, end = ex.cantus.length;
  const values = { ...canonValues(), from: barAt(from), to: barAt(to) - 1, free: barAt(free), end };
  return [t('canonTask', values), t(to < Infinity ? 'canonJoin' : from ? 'canonGoOn' : 'canonOpening', values), free < Infinity ? t(values.free === end ? 'canonLast' : 'canonFree', values) : to < Infinity ? '' : t('canonOpen', values)].filter(Boolean).join(' ');
}
// While you repair one: what changes together.
export const canonHelp = () => (ex.canon?.loose === false ? t('canonRepair', canonValues()) : '');
// Someone wants to write in the copy: where does that note come from?
export function copiedFrom(i) {
  const cell = cellOf(places()[i]) - ex.canon.distance;
  return t(cell < ex.begins[ex.lead] ? 'canonWaits' : 'canonCopied', { ...canonValues(), bar: Math.floor(cell / 8) + 1 });
}

// The same for a fugue: where the theme comes in, and where the voices close.
export function fugueTask() {
  const { plan } = ex, follow = 1 - ex.lead;
  const barIn = (voice) => Math.floor(plan.begins[voice] / 8) + 1;
  const values = { mode: ui.modeNames[ex.final], lead: voiceNames[ex.lead], follow: voiceNames[follow], Lead: lineWords(voiceNames[ex.lead]).Line, by: ex.answerBy, bars: ex.cantus.length, leadBar: barIn(ex.lead), followBar: barIn(follow) };
  if (plan.alone) return t('fugueAnswerTask', values);
  const [first, second] = CLOSES.map((where) => [...where[ex.final]].join(ui.or));
  if (plan.whole) return t('fugueWholeTask', { ...values, first, second, final: ex.final });
  const close = plan.last ? ex.final : [first, second][plan.round - 1];
  return t(plan.round === 1 ? (ex.own.length > 1 ? 'fugueFirstBoth' : 'fugueFirstTask') : ex.own.length > 1 ? 'fugueRoundBoth' : 'fugueRoundTask', { ...values, close });
}
// Each time that the whole theme is heard, and in a whole fugue the closes too.
function fugueHeard(l) {
  const { plan } = ex, sung = imitation.sungIn(shown(), l), barAt = (cell) => Math.floor(cell / 8) + 1;
  const entries = entriesIn(plan, sung).map(({ voice, start }) => t('fugueEntry', { voice: voiceNames[voice], bar: barAt(start) }));
  if (!entries.length) return '';
  const closes = plan.whole ? closesIn(sung).map(({ cell, letter }) => t('fugueCloseIn', { note: letter, bar: barAt(cell) })) : [];
  return t('fugueHeard', { entries: listed(entries) }) + (closes.length ? ' ' + t('fugueClosesHeard', { closes: listed(closes) }) : '');
}

// The panel for one note: the interval, how it fits, and what it has to do with the other voice.
export function pairParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)], { voice } = places()[i];
  if (openTest()) return [heading(pretty(n)), el('p', '', isCopied(i) ? copiedFrom(i) : t(isGiven(i) ? 'givenStart' : 'hiddenTest'))];
  const other = under(i), iv = other && interval(other, n);
  const pair = !other ? pretty(n) : t(n.midi > other.midi ? 'above' : n.midi < other.midi ? 'below' : 'same', { note: pretty(n), cantus: pretty(other) });
  const parts = [el('div', 'chips', heading(pair), iv && el('span', iv.kind === 'dissonant' ? 'passing' : iv.kind, intervalName(iv)), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.places.includes(i);
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const inCopy = voice !== ex.lead && imitation.copied(shown(), l).own.includes(i);
    parts.push(el('p', '', !other ? t('singsAlone') : iv.kind !== 'dissonant' ? t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] }) : t(tied(l, i) || !places()[i].at ? 'heldPair' : 'passingPair', { anInterval: withArticle(intervalName(iv)) }),
      from && !tied(l, i) ? ' ' + moveText(from, n, i) : ''), inCopy ? el('p', 'copy', ex.canon ? copiedFrom(i) : t(ex.plan ? 'inTheme' : 'inCopy')) : '');
  }
  const about = recognised(l);
  if (about) parts.push(el('p', 'soft', about));
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}
