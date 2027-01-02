// Draws the whole exercise page: the score, the panel and the buttons, and puts the buttons where they fit on this screen.

import { roomAt } from '../rhythm.js';
import { settings } from '../settings.js';
import { showTransport } from '../player.js';
import { $$, $, el } from '../page.js';
import { t, ui, onward, bellermann } from '../content.js';
import {
  inFour, switches, ex, narrow, finding, sideways, state, line, mode, heard, shown, chosen, drill, MODES, stepItems, stepAbout, guided,
  mixed, isFree, tied, looking, LAST, repaired, passed, isFull, several, blocked, isRest, isGiven, trio, inChorale, piece, freeVoices, isOpen, isEnded, barsWritten,
} from './open.js';
import { activeBar, hasOwnNotes, lengthHere, cellHere, tieHere, withDot } from './line.js';
import { isMain, isMore } from './parts.js';
import { swapTask } from './swapping.js';
import { fugueTask, canonTask, imitationTask } from './pair.js';
import { drawScore, staffNames } from './picture.js';
import { drawPanel } from './panel.js';

document.body.classList.toggle('four', inFour);
if (switches) {
  // One button for each voice, after the one for all of them.
  const [all] = $$('#voices button');
  $('#voices').replaceChildren(all, ...switches.map((name) => {
    const button = el('button', '', ex.swapped ? '' : t(name)); // the names of the staves come in drawControls
    button.dataset.voice = name;
    return button;
  }));
}
// Bach harmonised some tunes several times. Then each of his versions has a button beside your line.
if (ex.versions) {
  const [first] = $$('[data-view=fux]');
  first.replaceWith(...ex.versions.map((_, k) => {
    const button = el('button', '', k ? String(k + 1) : t('version', { by: ex.answerBy, number: 1 }));
    Object.assign(button.dataset, { view: 'fux', version: k });
    button.setAttribute('aria-label', t('version', { by: ex.answerBy, number: k + 1 }));
    return button;
  }));
}

export function drawAndShowPanel() {
  draw();
  // All found: now you need the whole score, which on a small screen doesn't fit together with a long explanation.
  if (narrow.matches && !finding()) $('.score-card').scrollIntoView({ block: 'start', behavior: 'smooth' });
  else $('#panel').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

export function draw() {
  drawScore();
  drawPanel();
  drawControls();
}

function press(buttons, isOn) {
  buttons.forEach((b) => b.setAttribute('aria-pressed', isOn(b)));
}

// With voices that can be swapped, the buttons have the names of the staves. A phone has room for short ones only.
function nameSwitches() {
  if (!ex.swapped) return;
  staffNames().forEach((name, k) => {
    const button = $(`#voices [data-voice=${switches[k]}]`), whole = name.join(' ');
    button.textContent = narrow.matches || sideways.matches ? ui.shortNames[switches[k]] : whole;
    button.setAttribute('aria-label', whole);
  });
}

export function drawControls() {
  const reading = state.view !== 'mine'; // Fux's line or the one with the mistakes: nothing to write there
  const n = line()[activeBar()];
  press($$('#modes button'), (b) => b.dataset.mode === mode);
  press($$('#views button'), (b) => b.dataset.view === state.view && Number(b.dataset.version ?? state.version) === state.version);
  press($$('#voices button'), (b) => (switches ? (b.dataset.voice === 'both' ? heard.size === switches.length : heard.has(b.dataset.voice)) : b.dataset.voice === state.playVoice));
  nameSwitches();
  press($$('[data-alter]'), (b) => Boolean(n) && Number(b.dataset.alter) === n.alter);
  if (ex.outer) $$('#voices button').forEach((b) => (b.hidden = b.dataset.voice !== 'both' && !shown().tracks[ex.names.indexOf(b.dataset.voice)].length));
  if (ex.versions) $('#source').textContent = sourceOf(chosen);
  $('#modes').hidden = Boolean(drill) || MODES.length < 2;
  $$('#modes button').forEach((b) => (b.hidden = !MODES.includes(b.dataset.mode)));
  // Fux's answer comes after Check, and stays once you have finished. The version with the mistakes stays at hand while you repair it.
  $('#views').hidden = finding() || (!drill && (!ex.answer || (!state.result && !state.solved && !reading)));
  $('[data-view=draft]').hidden = !drill;
  $$('[data-view=fux]').forEach((b) => (b.hidden = !(state.result || state.solved) || !ex.answer));
  $('[data-view=mine]').hidden = state.lost;
  // An upright phone has no room for this above the score, except for what to write, until the first note is there.
  const task = drill ? '' : ex.swapped ? swapTask() : ex.plan ? fugueTask() : ex.canon ? canonTask() : isOpen && freeVoices ? imitationTask() : '', first = Boolean(task) && !reading && !hasOwnNotes();
  $('#mode-help').classList.toggle('task', first);
  $('#mode-help').textContent = narrow.matches && first ? task : [task || (stepItems[0] === chosen ? stepAbout : ''), isEnded() ? t(mode + 'Help' + (ex.melody && mode === 'practice' ? 'Melody' : '')) : t(freeVoices ? 'openHelpCopies' : 'openHelp')].filter(Boolean).join(' ');
  $('#hints-label').hidden = !guided();
  $('#lengths').hidden = !mixed || finding();
  if (mixed && !reading) {
    press($$('[data-size]'), (b) => isFree(state.selected) && Number(b.dataset.size) === lengthHere());
    $$('[data-size]').forEach((b) => (b.disabled = !isFree(state.selected) || Number(b.dataset.size) > roomAt(cellHere())));
    const tie = tieHere();
    press([$('#dot')], () => isFree(state.selected) && withDot() < lengthHere());
    press([$('#tie')], () => tie >= 0 && tied(line(), tie));
    $('#dot').disabled = !isFree(state.selected) || withDot() > roomAt(cellHere());
    $('#tie').disabled = !isFree(state.selected) || tie < 0;
  } else if (mixed) $$('#lengths button').forEach((b) => (b.disabled = true));
  // While you look for a mistake there is nothing to write yet, so the piano and its tools stay away.
  $('#tools').hidden = $('#fold').hidden = $('#move').hidden = finding() || looking();
  $('#to-before').disabled = state.selected <= 0;
  $('#to-after').disabled = state.selected >= LAST();
  $('#clear').hidden = Boolean(drill);
  $('#revert').hidden = reading || !repaired();
  const after = (passed() && !looking()) || state.lost ? onward(chosen) : [];
  const ahead = after.find(isMain), more = after.find(isMore);
  if (ahead && (narrow.matches || sideways.matches)) {
    ahead.setAttribute('aria-label', ahead.textContent);
    ahead.textContent = ahead.dataset.short ?? t('nextItem');
  }
  $('#ahead').replaceChildren(ahead ?? '', ahead ? more ?? '' : '');
  $('#ends').hidden = !isOpen;
  $('#end').hidden = isEnded();
  $('#end').disabled = Boolean(blocked()) || barsWritten() < 3;
  $('#go-on').hidden = !isOpen || !isEnded();
  $('#check').hidden = Boolean(ahead) || !isEnded() || guided() || Boolean(drill?.asking);
  $('#check').textContent = t(finding() ? 'drillHere' : looking() ? 'listedCorrect' : drill ? 'drillCheck' : 'check');
  $('#check').disabled = reading && !looking();
  $('#check').classList.toggle('main', isFull());
  placeAct();
  document.body.classList.toggle('listing', looking());
  if (looking()) document.body.style.setProperty('--score', $('.score-card').offsetHeight + 'px');
  $('#next').hidden = Boolean(ahead) || !guided();
  $('#next').textContent = t(isFull() ? 'finish' : narrow.matches || sideways.matches || innerWidth <= 700 ? 'nextShort' : several || ex.own?.length > 1 ? 'nextNote' : 'next');
  $('#next').disabled = reading || Boolean(blocked()) || !(line()[state.selected] || isRest(state.selected));
  $('#rest').setAttribute('aria-pressed', isRest(state.selected) && !isGiven(state.selected));
  $('#rest').disabled = reading || !isFree(state.selected);
  $('#delete').disabled = reading || !(n || isRest(state.selected)) || isGiven(n ? activeBar() : state.selected);
  $$('[data-alter]').forEach((b) => (b.disabled = reading || !n || isGiven(activeBar())));
  $('#undo').disabled = reading || !state.undo.some((u) => u.mode === mode);
  $('#clear').disabled = reading || !hasOwnNotes();
  $('#voices').hidden = !ex.cantus;
  $$('[data-save]').forEach((b) => (b.disabled = finding() || (!reading && !drill && !hasOwnNotes())));
  $('#piano').hidden = !settings.piano || finding() || looking();
  $('#fold').textContent = t(settings.piano ? 'fold' : 'keyboard'); // the triangle comes from style.css
  $('#fold').setAttribute('aria-expanded', settings.piano);
  placeSpeed();
}

export function drawPlay() {
  showTransport($('#play'), $('#stop'), state.playing !== null ? 'playing' : state.paused ? 'paused' : 'idle', t('play'));
}

export const notify = (text) => ($('#notice').textContent = text);

// The button for the next step stands under the score, beside Options. On a phone it stands beside the piano, near the thumb,
// and sideways that is also next to the score. Upright without a piano it goes up to the score again.
function placeAct() {
  const alone = finding() || looking(); // nothing to write, so no piano
  const [parent, before] = sideways.matches || (narrow.matches && !alone) ? [$('.edit'), null] : [$('.go'), $('#options')];
  if ($('#act').parentElement !== parent) parent.insertBefore($('#act'), before);
  // Where a piece of your own ends stands above the score there, because that row is full. Sideways it is beside Options, or in it.
  if (isOpen && narrow.matches) $('.over').append($('#ends'));
  else if (isOpen && sideways.matches) {
    const menu = $('#options .menu'), top = () => $('#options').offsetTop;
    menu.prepend($('#ends'));
    const usual = top();
    $('#options').before($('#ends'));
    if (top() > usual + 20) menu.prepend($('#ends')); // it would need a row of its own
  }
  else $('#act').prepend($('#ends'));
  $('.input-bar').classList.toggle('bare', alone && !sideways.matches);
}

// ♭ ♮ ♯, delete, undo and Clear sit beside Options. On a phone they sit at the bottom, near the thumb.
// Sideways Clear moves into Options, and the speed too where it doesn't fit, so that all buttons stand in one row.
export function placeTools() {
  nameSwitches();
  if (narrow.matches) $('.edit').prepend($('#tools'));
  else $('.transport .spacer').after($('#tools'));
  // Three voices have more buttons, so upright the speed goes there too.
  if (sideways.matches) placeSpeed();
  else if (narrow.matches && (trio || ex.swapped)) $('#options .menu').prepend($('.tempo'));
  else $('#voices').after($('.tempo'));
  // The sound stands beside the speed. On a phone there is no room for it, so there it is in Options.
  if (sideways.matches || narrow.matches) $('#options .menu').prepend(...$$('#options .tempo'), $('#sound-label'));
  else $('.tempo').after($('#sound-label'));
  if (sideways.matches || narrow.matches) $('#options .menu').append($('#clear')); // on a phone there is no room for it
  else $('#tools').append($('#clear'));
  showTop(false);
}
// Sideways the speed stands beside Options when the other buttons leave room for it. Otherwise it is the first thing in Options.
export function placeSpeed() {
  const row = $('.transport'), speed = $('.tempo');
  if (!sideways.matches || document.body.classList.contains('top-open')) return;
  const widths = [...row.children].filter((part) => part !== speed && part.offsetWidth && !part.matches('.spacer')).map((part) => part.getBoundingClientRect().width);
  const gap = parseFloat(getComputedStyle(row).columnGap);
  const free = row.clientWidth - widths.reduce((sum, width) => sum + width + gap, gap); // one gap more, for the spacer
  const fits = free >= 142; // its least width in css/style.css, and a little for rounding
  if (fits !== (speed.parentElement === row)) (fits ? $('.go').before(speed) : $('#options .menu').prepend(speed));
}
// Sideways the top of the page (menu, steps, title and modes) comes in place of the exercise when you ask for it.
export function showTop(open) {
  document.body.classList.toggle('top-open', open);
  $('#show-top').setAttribute('aria-expanded', open);
  placeSpeed();
}

// "Bb major" -> "B♭ major"
const nameOfKey = (key) => key.replace(/^([A-G])b/, '$1♭').replace('#', '♯');
export function sourceOf(e) {
  if (isOpen) return '';
  if (ex.melody) return e.blank === 'all' ? '' : t('melodySource');
  if (drill?.list) return t('listedSource', drill);
  if (inChorale) return t(drill ? 'choraleDrillSource' : 'choraleSource', piece()) + (piece().from ? ' ' + t('movedFrom', { key: nameOfKey(piece().from) }) : '');
  if (freeVoices) return t((ex.correctedBy ? 'correctedSource' : drill ? 'imitationDrillSource' : 'answerBy') + (ex.book && !ex.correctedBy ? 'In' : ''), ex);
  if (drill && ex.swap) return t(ex.book ? 'imitationDrillSourceIn' : 'imitationDrillSource', { answerBy: ex.answerBy, book: ex.book, page: ex.page });
  if (e.answerBy) return t(e.book ? 'answerByIn' : 'answerBy', e);
  if (drill?.lineBy) return t('drillBy', drill);
  if (e.mine) return t('mineSource');
  if (e.by) return t(e.given ? 'melodyGiven' : e.from ? 'melodyByFrom' : 'melodyBy', e);
  if (bellermann.includes(e)) return t('bellermannSource', { page: e.page });
  if (drill?.page) return t('drillPupilPage', { page: drill.page });
  return t(!drill ? 'exerciseSource' : drill.group === 'pupil' ? 'drillPupilSource' : 'drillSource', { figure: drill?.figure ?? ex.figure });
}
// On a small screen the bar with the piano would cover the lower staff.
export function showStaves() {
  if (sideways.matches) return; // there it always fits
  const bar = $('.input-bar');
  const hidden = $(inFour ? '.transport' : '.score-card').getBoundingClientRect().bottom + 8 - (bar.offsetHeight ? bar.getBoundingClientRect().top : innerHeight);
  // What to write comes before the lower staff: see drawControls.
  const top = narrow.matches && $('#mode-help.task') ? $('#mode-help') : $('.score-card');
  if (hidden > 0) scrollBy(0, Math.min(hidden, top.getBoundingClientRect().top - (top.id ? 8 : 0)));
}
