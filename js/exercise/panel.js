// The panel beside the score: the bar you are in, or what Check found.

import { pretty } from '../music.js';
import * as harmony from '../harmony.js';
import { settings } from '../settings.js';
import { $, el, link, addressOf, pageAddress } from '../page.js';
import { allEntries } from '../store.js';
import { ui, faulty, t, ruleLink, byId, noCloseText } from '../content.js';
import { canKeep, addMelody, noClose } from '../mine.js';
import { workOf, exercisesOf } from '../works.js';
import {
  drill, state, shownLine, places, placeName, guided, mode, trio, ex, mixed, LAST, isRest, freeVoices, isGiven, isCopied, voiceNames, sideways, isFree,
  inChorale, isOpen, isEnded, openTest, check, candidates, mine, shown, barOf, barName, act, chosen, line,
} from './open.js';
import { allowedNow, hasOwnNotes, lengthRemarks } from './line.js';
import { markBox, remarksHere, markText, farewell, listed } from './parts.js';
import { sameNote, smallFix } from '../remarks.js';
import { melodyParts } from './alone.js';
import { twoParts } from './two.js';
import { freeParts } from './free-two.js';
import { swapTask } from './swapping.js';
import { trioParts } from './more.js';
import { imitationTask, pairParts, recognised, copiedFrom } from './pair.js';
import { askedFor, choraleParts } from './chorale.js';
import { drillParts } from './drill.js';

export function drawPanel() {
  firstNote();
  const panel = $('#panel');
  panel.scrollTop = 0; // sideways on a phone the panel scrolls by itself
  if (drill && state.view !== 'fux') return panel.replaceChildren(...drillParts());
  // Where the old teacher does something that Fux doesn't, a note says so beside his line.
  const note = state.view === 'fux' && faulty.notes[ex.id];
  if (drill?.list) return panel.replaceChildren(el('p', '', faulty.lines[drill.id].better), ...barParts(state.explain));
  panel.replaceChildren(...(note ? [el('p', 'soft', note)] : []), ...unusualParts(), ...(state.result && state.showResult && state.view === 'mine' ? resultParts() : barParts(state.explain)));
}

// Until you have written a first note anywhere, a line above the piano says how.
function firstNote() {
  const written = () => Object.entries(allEntries()).some(([key, { value }]) => key.startsWith('lines.') && value && Object.entries(value).some(([mode, notes]) => mode !== 'cuts' && notes.some(Boolean)));
  let node = $('#first-note');
  if (drill || written()) return node?.remove();
  if (node) return;
  node = el('p', '', ui[matchMedia('(pointer: coarse)').matches ? 'firstNoteTouch' : 'firstNotePointer'], ' ', link(pageAddress('how-it-works') + '#notes', '', ui.moreOnNotes));
  node.id = 'first-note';
  $('.input-bar').prepend(node);
}

function barParts(i) {
  const l = shownLine(), slots = places();
  const n = l[i];
  const heading = (text) => el('h2', '', el('span', 'soft', placeName(i) + ' '), text);
  const back = state.result && state.view === 'mine' ? backToResult() : null;

  if (!n) {
    if (isCopied(i) && !isRest(i)) return [heading(''), el('p', '', copiedFrom(i)), hasOwnNotes() ? '' : el('p', '', imitationTask())];
    const key = guided() ? (settings.hints ? 'emptyGuided' : 'emptyGuidedNoHints') : mode === 'practice' ? 'emptyPractice' : isEnded() ? 'emptyTest' : 'emptyTestOpen';
    const holding = trio ? ex.moving === slots[i].voice && slots[i].bar && slots[i].length < 1 && !slots[i].at && l[i - 1] && (ex.trio === 4 || (ex.trio === 2 && isEnded() && ex.names.length > 2 && slots[i].bar === ex.cantus.length - 2) || (mixed && slots[i - 1].at % 0.5 === 0)) : ex.species >= 4 && slots[i].at === 0 && i < LAST() && l[i - 1] && slots[i - 1].at % 0.5 === 0;
    if (isRest(i) && !freeVoices) return [heading(t('aRest')), ...restParts(i), back ?? ''];
    if (isRest(i)) return [heading(''), el('p', '', t(isGiven(i) ? 'restBefore' : 'restHere', { voice: voiceNames[slots[i].voice] })), isGiven(i) ? el('p', '', imitationTask()) : ''];
    const none = (mixed || isOpen) && guided() && settings.hints && !allowedNow().length;
    return [heading(''), freeVoices && !hasOwnNotes() && (!ex.plan || sideways.matches) ? el('p', '', imitationTask()) : '', ex.swapped && !hasOwnNotes() && sideways.matches ? el('p', '', swapTask()) : '', isFree(i) ? el('p', '', t('chooseLength')) : '', inChorale && guided() ? el('p', '', askedFor(i)) : '', el('p', '', t(none ? (isFree(i) ? 'noneAtLength' : 'noneHere') : key)), holding ? el('p', '', t('holdOver', { note: pretty(l[i - 1]) })) : '',
      ...(mixed && guided() && settings.hints && isFree(i) ? lengthRemarks().map((m) => markBox(m, 'weak')) : [])];
  }
  if (ex.melody) return melodyParts(i, heading, back);
  if (freeVoices) return pairParts(i, heading, back);
  if (inChorale) return choraleParts(i, heading, back);
  if (isOpen && ex.names.length === 2) return freeParts(i, heading, back);
  if (trio) return trioParts(i, heading, back);
  return twoParts(i, heading, back);
}

// The panel for a rest: what the marks say about it, and else that the line hasn't begun yet.
function restParts(i) {
  if (openTest()) return [el('p', '', t('restHelp'))];
  const marks = check(shown(), shownLine()), here = (m) => m.bar === i;
  const mistakes = guided() || state.result || state.view !== 'mine' ? marks.mistakes.filter(here) : [], weak = remarksHere(marks, i, here);
  return [...mistakes.map((m) => markBox(m, 'mistake')), el('p', '', t(places().slice(0, i).every((s) => s.rest) ? 'restOpening' : 'restHelp')),
    ...(weak.length ? [el('h3', '', t('worthALook')), ...weak.map((m) => markBox(m, 'weak'))] : [])];
}

function backToResult() {
  const { mistakes, weak } = state.result;
  if (!mistakes.length && !weak.length) return null;
  const button = el('button', 'quiet back', '← ' + t('mistakes'));
  if (!mistakes.length) button.textContent = '← ' + t('check');
  button.onclick = () => { state.showResult = true; drawPanel(); };
  return button;
}

function resultParts() {
  const { mistakes, weak } = state.result, ownWork = chosen.piece || chosen.blank === 'all';
  const count = mistakes.length;
  const title = count === 0 ? t(mode === 'test' ? 'resultPassTest' : 'resultPass') : count === 1 ? t('resultFailOne') : t('resultFail', { count });
  const parts = [el('h2', count ? 'bad' : 'good', title), ...(!count && ownWork ? savedParts() : []), freeVoices ? el('p', '', recognised(line())) : '', ...mistakes.map(row)];
  const warnings = weak.filter(isWarning), remarks = weak.filter((m) => !isWarning(m));
  if (warnings.length) parts.push(el('h3', 'bad', t('resultWarn')), ...warnings.map(row));
  const several = freeVoices || isOpen || ex.own?.length > 1;
  if (remarks.length) parts.push(el('h3', '', t(ex.melody ? 'resultWeakMelody' : several ? 'resultWeakLines' : 'resultWeak')), ...remarkRows(remarks, true));
  else if (!count && !warnings.length) parts.push(el('p', '', t('resultWeakNone')));
  if (!count) {
    if (!chosen.next) parts.push(el('p', 'soft', t(chosen.piece ? 'pieceNoAnswer' : !ex.answer ? 'noAnswer' : ex.versions ? 'answersCompare' : chosen.answerBy ? 'answerCompare' : 'resultCompare', { ...chosen, count: ex.versions?.length })));
    if (inChorale && !ex.versions) parts.push(el('p', 'soft', t('sameAsBach', { same: harmony.sameAsAnswer(ex, line()), all: line().length })));
    parts.push(...farewell());
  }
  return parts;
}

const isWarning = (m) => m.id === 'crossingClose';

function whereOf(m) {
  return m.bar === null ? t('wholeLine') : m.from !== undefined && barOf(m.from) !== barOf(m.bar) ? t('bar', { bar: `${barOf(m.from)}–${barOf(m.bar)}` }) : barName(barOf(m.bar));
}

// A click on a mark goes to its bar and lets you hear it.
function goTo(m) {
  if (m.bar === null) return;
  state.showResult = false;
  act.select(m.bar);
  act.sound(m.from !== undefined ? [m.from, m.bar] : [m.bar], m.id.startsWith('swap') ? 'swapped' : 'both');
}

const inWords = (m) => {
  const { title, why } = markText(m);
  return [el('strong', '', title), el('span', 'why', why)];
};

function row(m) {
  const button = el('button', 'row ' + m.level, el('span', 'where', whereOf(m)), el('span', '', ...inWords(m)));
  button.onclick = () => goTo(m);
  return el('div', 'result', button, ruleLink(m.id, chosen));
}

// Remarks on one note make one box. "own": the line is yours, so a way out may be named.
function remarkRows(marks, own) {
  return sameNote(marks).map(({ at, marks: group }) => {
    if (group.length === 1) return row(group[0]);
    const place = (i) => placeName(i).toLowerCase();
    const fix = own && fixFor(group);
    const button = el('button', 'row weak', el('span', 'where', barName(barOf(at))), el('span', '',
      el('strong', '', t('sameNoteTitle', { count: group.length })),
      el('span', 'why', t('sameNoteWhy', { note: pretty(shownLine()[at]), place: place(at) })),
      ...group.flatMap(inWords),
      fix ? el('span', 'why', t('sameNoteFix', { changes: listed(fix.map(({ i, n }) => t('sameNoteChange', { note: pretty(n), old: pretty(line()[i]), place: place(i) }))) })) : ''));
    button.onclick = () => goTo(group.find((m) => m.bar === at) ?? group[0]);
    // Each rule once, named after its remark, so that the links can be told apart.
    const rules = new Map();
    for (const m of group) {
      const rule = ruleLink(m.id, chosen);
      if (!rule || rules.has(rule.href)) continue;
      rule.textContent = markText(m).title;
      rules.set(rule.href, rule);
    }
    return el('div', 'result', button, rules.size ? el('p', 'rules', el('span', 'soft', t('seeRules')), ...rules.values()) : '');
  });
}

// Only for one line of fixed places against a cantus firmus. It takes a moment to search, so what was found is kept.
const fixes = new Map();
function fixFor(group) {
  if (ex.melody || trio || freeVoices || isOpen || inChorale || mixed) return null;
  const key = JSON.stringify([line().map((n) => n?.name), group.map((m) => [m.id, m.bar])]);
  if (!fixes.has(key)) fixes.set(key, smallFix(mine(), line(), group, { check, candidates }));
  return fixes.get(key);
}

// Beside the teacher's line: what the same checker finds in it, folded away until you ask.
let unfolded = false;
function unusualParts() {
  if (state.view !== 'fux' || drill || inChorale || !ex.answer) return [];
  const { mistakes, weak } = check(shown(), shownLine());
  if (!mistakes.length && !weak.length) return [];
  const box = el('details', 'unusual', el('summary', '', t('unusual', { name: chosen.answerBy ?? 'Fux' })), el('p', 'soft', t('unusualWhy')), ...mistakes.map(row), ...remarkRows(weak, false));
  box.open = unfolded;
  box.ontoggle = () => (unfolded = box.open);
  return [box];
}

// What you wrote from the first note to the last is kept in "Your work".
function savedParts() {
  if (chosen.next) { // the cantus firmus of a piece: the button for the other voices stands beside Options, when there can be one
    const clash = noClose(exercisesOf(workOf(chosen.piece))[1]);
    return clash ? [el('p', '', noCloseText(clash))] : [];
  }
  return [el('p', '', t('pieceSaved'), link(pageAddress('your-work'), '', t('yourWork')), '.'), ...(chosen.blank ? offerMelody() : [])];
}

// A finished melody of your own can be the cantus firmus in every species. It is kept as it is now.
function offerMelody() {
  const notes = line().map((n) => n.name);
  if (!canKeep(notes)) return [];
  const button = el('button', '', t('mineUse'));
  button.onclick = () => {
    addMelody(notes);
    location.assign(addressOf(byId('species1-melodies')) + '#own-melodies');
  };
  return [el('p', '', t('mineOffer')), el('p', '', button)];
}
