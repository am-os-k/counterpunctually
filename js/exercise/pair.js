// Imitation and fugues in two, three and four voices, on the screen. The rules are in js/imitation.js and js/fugue.js.

import { pretty, interval } from '../music.js';
import * as imitation from '../imitation.js';
import { CLOSES, entriesIn, closesIn } from '../fugue.js';
import * as melody from '../melody.js';
import { asWritten } from '../open-piece.js';
import { cellOf } from '../rhythm.js';
import { chordKind } from '../trio.js';
import { el, fill } from '../page.js';
import { t, words, ui } from '../content.js';
import { shown, ex, rangeAt, places, voiceNames, shownLine, before, openTest, isGiven, isCopied, under, chordOf, check, guided, state, tied, inFour, sideways, candidates } from './open.js';
import { withArticle, lineWords, listed, intervalName, moveName, whyBlocked, markBox, moveText, remarksHere } from './parts.js';

// The staves of an imitation, with the intervals between them. With more than two they are the ones above the lowest note.
export function pairPicture(l, hidden, marks, copy) {
  const now = shown(), many = ex.names.length > 2;
  return {
    free: true, // every voice may have short notes, so the bars stay wide
    staves: ex.names.map((_, voice) => {
      const from = now.starts[voice], own = from !== undefined;
      const notes = own ? l.slice(from, from + now.tracks[voice].length) : ex.voices[voice];
      const usual = own ? rangeAt(from) : notes.filter(Boolean), steps = usual.map((n) => n.step);
      const low = Math.min(...steps), high = Math.max(...steps);
      const middle = ex.open && candidates(now, from).filter((n) => Math.abs(n.step - (low + high) / 2) <= 2); // without an answer, what lies well for this voice
      const answer = ex.open ? [...middle, ...notes.filter(Boolean)] : (own ? ex.answer.slice(ex.starts[voice], ex.starts[voice] + ex.tracks[voice].length) : notes).filter(Boolean);
      // Four staves, or three sideways on a phone, stand closer together, with room for the old teacher's notes and yours.
      const used = [...answer, ...notes.filter(Boolean)].map((n) => n.step);
      const room = inFour || (many && sideways.matches) ? [Math.min(...used), Math.max(...used)] : [low, high];
      return { notes, slots: now.tracks[voice], clef: melody.bestClef(answer), low, high, ...(many && { room }),
        ...(own ? { from } : { ties: imitation.givenTies(ex, voice), classes: notes.map((_, i) => (copy?.given[voice].includes(i) ? 'copy' : '')) }) };
    }),
    // Sideways four staves would get too small to read with the intervals between them. The panel names them too.
    rows: hidden || (inFour && sideways.matches) ? [] : imitation.rowsOf(now, l, (cell, kind = /Clash|Resolve|Unprepared|Parallel|Hidden|imEnd|imClose/, voice = 0) => marks.some((m) => kind.test(m.id) && cellOf(places()[m.bar]) === cell && (!many || m.voices.includes(voice)))),
  };
}

// What the exercise asks, with what the old teacher did.
const followAt = (iv, above) => (iv.semitones === 0 ? t('atUnison') : t(above ? 'atAbove' : 'atBelow', { number: withArticle(words.number[iv.number]) }));
const barsLong = (cells) => t(cells === 8 ? 'oneBar' : cells % 8 ? 'someBarsHalf' : 'someBars', { count: Math.floor(cells / 8) });
export function imitationTask() {
  if (ex.open) return openTask();
  if (ex.plan) return fugueTask();
  if (ex.canon) return canonTask();
  const { interval: iv, above, delay, kind } = imitation.imitationIn(ex, ex.sung);
  const values = { by: ex.answerBy, lead: voiceNames[ex.lead], follow: voiceNames[1 - ex.lead], need: ex.aim, at: followAt(iv, above), after: barsLong(delay) };
  return t(ex.own.length > 1 ? 'imitationBoth' : 'imitationOne', values) + (kind === 'inverted' ? ' ' + t('imitationInverted', values) : '');
}
// What the checker recognises in the line: how the second voice follows the first.
export function recognised(l) {
  const sung = imitation.sungIn(shown(), l), ex = asWritten(shown(), sung);
  if (ex.plan) return fugueHeard(ex, sung);
  if (ex.canon) return '';
  const found = imitation.imitationIn(ex, sung);
  if (!found || found.count < 2) return '';
  const values = { follow: voiceNames[1 - ex.lead], at: followAt(found.interval, found.above), after: barsLong(found.delay), count: found.count, kind: ui.imitationKinds[found.kind] };
  return t(found.count < ex.aim && !found.why ? 'copySoFar' : 'copyFound', values) + (found.count >= imitation.LEAST ? ' ' + t(found.strict ? 'copyStrict' : 'copyFree') : '');
}

// A piece of your own: every staff is empty.
const openTask = () => (ex.canon ? t('canonOpenTask', canonValues()) : t(ex.plan ? 'fugueOpenTask' : 'imitationOpenTask'));

// In a canon you write the voice that leads, and the other one copies it by itself.
const canonValues = () => {
  const { interval: iv, above, delay } = imitation.imitationIn(ex, ex.sung);
  return { lead: voiceNames[ex.lead], follow: voiceNames[1 - ex.lead], at: followAt(iv, above), after: barsLong(delay) };
};
export function canonTask() {
  if (ex.open) return openTask();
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
  if (ex.open) return openTask();
  const { plan } = ex;
  if (plan.many) return partTask();
  const follow = 1 - ex.lead;
  const barIn = (voice) => Math.floor(plan.begins[voice] / 8) + 1;
  const values = { mode: ui.modeNames[ex.final], lead: voiceNames[ex.lead], follow: voiceNames[follow], Lead: lineWords(voiceNames[ex.lead]).Line, by: ex.answerBy, bars: ex.cantus.length, leadBar: barIn(ex.lead), followBar: barIn(follow) };
  if (plan.alone) return t('fugueAnswerTask', values);
  const [first, second] = CLOSES.map((where) => [...where[ex.final]].join(ui.or));
  if (plan.whole) return t('fugueWholeTask', { ...values, first, second, final: ex.final });
  const close = plan.last ? ex.final : [first, second][plan.round - 1];
  return t(plan.round === 1 ? (ex.own.length > 1 ? 'fugueFirstBoth' : 'fugueFirstTask') : ex.own.length > 1 ? 'fugueRoundBoth' : 'fugueRoundTask', { ...values, close });
}
// With three or four voices: which part of the fugue it is, and where the voices bring the theme.
function partTask() {
  const { plan } = ex, barIn = (voice) => Math.floor(plan.begins[voice] / 8) + 1;
  const enters = ex.names.map((_, voice) => voice).filter((voice) => voice !== ex.lead && plan.begins[voice] !== undefined).sort((a, b) => plan.begins[a] - plan.begins[b]);
  const values = { mode: ui.modeNames[ex.final], by: ex.answerBy, bars: ex.cantus.length, final: ex.final, lead: voiceNames[ex.lead], leadBar: barIn(ex.lead), follow: voiceNames[ex.own[0]], followBar: barIn(ex.own[0]),
    enters: listed(enters.map((voice) => t('fugueEnters', { voice: voiceNames[voice], bar: barIn(voice) }))) };
  if (plan.whole) return t('fuguePartWhole', values);
  const all = ex.own.length > 1;
  return `${t(all ? 'fuguePartAll' : plan.round === 1 ? 'fuguePartFirst' : 'fuguePartLater', values)} ${t(plan.last ? 'fuguePartEnd' : 'fuguePartStop', values)}`;
}
// Each time that the whole theme is heard, and in a whole fugue the closes too.
function fugueHeard({ plan }, sung) {
  const barAt = (cell) => Math.floor(cell / 8) + 1;
  const entries = entriesIn(plan, sung).map(({ voice, start }) => t('fugueEntry', { voice: voiceNames[voice], bar: barAt(start) }));
  if (!entries.length) return '';
  const closes = plan.whole ? closesIn(sung).map(({ cell, letter }) => t('fugueCloseIn', { note: letter, bar: barAt(cell) })) : [];
  return t('fugueHeard', { entries: listed(entries) }) + (closes.length ? ' ' + t('fugueClosesHeard', { closes: listed(closes) }) : '');
}

// The panel for one note: the interval, how it fits, and what it has to do with the other voice.
export function pairParts(i, heading, back) {
  const l = shownLine(), n = l[i], from = l[before(i)], { voice, at } = places()[i];
  if (openTest()) return [heading(pretty(n)), el('p', '', isCopied(i) ? copiedFrom(i) : t(isGiven(i) ? 'givenStart' : 'hiddenTest'))];
  // With more than two voices: the interval above the lowest note, or if this is the lowest, the ones of all the others above it.
  const chord = chordOf(l, i), many = chord.length > 2, others = chord.filter((o, v) => o && v !== voice), low = under(i);
  const other = !many ? low : low === chord[voice] || !others.length ? null : low, iv = other && interval(other, n);
  const all = !many || other ? [iv] : others.map((o) => interval(n, o)), clash = all.find((o) => o?.kind === 'dissonant');
  const pair = !other ? pretty(n) : t(n.midi > other.midi ? 'above' : n.midi < other.midi ? 'below' : 'same', { note: pretty(n), cantus: pretty(other) });
  const parts = [el('div', 'chips', heading(pair), ...all.map((o) => o && el('span', o.kind === 'dissonant' ? 'passing' : o.kind, intervalName(o))), from && el('span', '', moveName(from, n)))];
  const why = whyBlocked(i);
  if (why) return [...parts, ...why];

  const marks = check(shown(), l);
  const here = (m) => m.places.includes(i);
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [];
  parts.push(...mistakes.map((m) => markBox(m, 'mistake')));
  if (!marks.mistakes.some(here)) {
    const inCopy = isCopied(i) || (voice !== asWritten(shown(), imitation.sungIn(shown(), l)).lead && imitation.copied(shown(), l).own.includes(i));
    parts.push(el('p', '', !others.length ? t(many ? 'singsAloneMany' : 'singsAlone') : clash ? t(tied(l, i) || !at ? 'heldPair' : 'passingPair', { anInterval: withArticle(intervalName(clash)) }) : many && chord.every(Boolean) ? fill(words.chord[chordKind(chord)], { notes: [...new Set([...chord].reverse().map(pretty))].join(', ') }) : !iv ? t('lowestHere') : t('goodInterval', { anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] }),
      from && !tied(l, i) ? ' ' + moveText(from, n, i) : ''), inCopy ? el('p', 'copy', ex.canon ? copiedFrom(i) : t(ex.plan ? 'inTheme' : 'inCopy')) : '');
  }
  const about = recognised(l);
  if (about) parts.push(el('p', 'soft', about));
  const weak = remarksHere(marks, i, here);
  if (weak.length) parts.push(el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak')));
  if (back) parts.push(back);
  return parts;
}
