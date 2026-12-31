// The exercise page: connects the buttons, the keys and a MIDI keyboard to the parts in js/exercise/, and starts.

import { stopPlaying, playAgain, speedControl, soundControl, stopButton } from './player.js';
import { getReady } from './sound.js';
import { keep, settings } from './settings.js';
import { $$, $, startPage } from './page.js';
import { t, ui, titleOf, titleOfPage } from './content.js';
import { drawPath } from './path.js';
import { midiInputs, pickInput, listenTo, midiSupported, connectMidi } from './midi.js';
import {
  mode, setMode, step, state, places, varied, ex, looking, LAST, isOpen, freeVoices, heard, switches, finding, inChorale, trio, mixed, guided, drill,
  narrow, sideways, chosen,
} from './exercise/open.js';
import { drawScore, score } from './exercise/picture.js';
import { notify, showTop, draw, drawControls, placeTools, sourceOf, drawPlay, showStaves, placeSpeed } from './exercise/screen.js';
import { togglePlaying, stopAll, sound, startPlaying, playFrom } from './exercise/playing.js';
import { saveAs } from './exercise/saving.js';
import {
  dropBlocked, openFirstEmpty, writeRest, setDot, setTie, setLength, alter, erase, undo, clear, next, sayHere, runCheck, endHere, goOn, revert, move,
  shift, selectVoice, writeLetter, writeMidi,
} from './exercise/writing.js';
import { box } from './exercise/pointer.js';

// --------------------------------------------------------------------- buttons

$$('#modes button').forEach((b) => (b.onclick = () => {
  if (b.dataset.mode === mode) return;
  stopPlaying();
  dropBlocked();
  setMode(b.dataset.mode);
  if (step === 'more') keep({ mode });
  notify('');
  Object.assign(state, { result: null, view: 'mine' });
  showTop(false);
  openFirstEmpty();
}));
$$('#views button').forEach((b) => (b.onclick = () => {
  stopPlaying();
  const { bar, at } = places()[state.selected];
  state.view = b.dataset.view;
  if (b.dataset.version) state.version = Number(b.dataset.version);
  state.showResult = state.view === 'mine';
  // The other line can have other places. Then you stay in the same bar.
  if (varied || ex.versions) state.selected = Math.max(0, places().findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at)));
  state.selected = Math.min(state.selected, LAST());
  state.explain = state.selected;
  draw();
}));
$$('#voices button').forEach((b) => (b.onclick = () => {
  state.playVoice = b.dataset.voice;
  if ((freeVoices || isOpen) && !switches) { heard.clear(); ex.names.forEach((voice) => ['both', voice].includes(state.playVoice) && heard.add(voice)); }
  else if (switches && state.playVoice === 'both') switches.forEach((voice) => heard.add(voice));
  else if (switches && !heard.delete(state.playVoice)) heard.add(state.playVoice);
  if (switches && !heard.size) switches.forEach((voice) => heard.add(voice)); // silence is no choice
  drawControls();
  playAgain();
}));
$('#rest').onclick = writeRest;
$('#dot').onclick = setDot;
$('#tie').onclick = setTie;
$$('[data-size]').forEach((b) => (b.onclick = () => setLength(Number(b.dataset.size))));
$$('[data-alter]').forEach((b) => (b.onclick = () => alter(Number(b.dataset.alter))));
$('#delete').onclick = erase;
$('#undo').onclick = undo;
$('#clear').onclick = () => { clear(); $('#options').open = false; };
$$('[data-save]').forEach((b) => (b.onclick = () => { $('#options').open = false; saveAs(b.dataset.save); }));
$('#next').onclick = next;
$('#end').onclick = () => { $('#options').open = false; endHere(); };
$('#go-on').onclick = () => { $('#options').open = false; goOn(); };
$('#check').onclick = () => (finding() ? sayHere() : looking() ? $('[data-view=mine]').click() : runCheck());
$('#revert').onclick = revert;
$('#play').onclick = togglePlaying;
$('#stop').onclick = stopAll;
stopButton($('#stop'));

speedControl($('.tempo'), inChorale);
soundControl($('#sound'), { chosen: () => state.playing === null && sound([state.explain]), failed: () => notify(t('soundFailed')) });
$('#hints').checked = settings.hints;
$('#hints').onchange = (e) => { keep({ hints: e.target.checked }); draw(); };
$('#to-before').onclick = () => move(-1);
$('#to-after').onclick = () => move(1);
$('#fold').onclick = () => { keep({ piano: !settings.piano }); drawControls(); };

// ------------------------------------------------------------------------ keys

document.addEventListener('keydown', (e) => {
  if ($('#dialog').open || e.target.matches('select, input[type=text]')) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return undo(); }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const onSlider = e.target.matches('input[type=range]');
  const onButton = e.target.matches('button, summary, a, input[type=checkbox]');
  if (onSlider && e.key.startsWith('Arrow')) return; // the arrow keys move the slider
  const actions = {
    ArrowUp: () => shift(e.shiftKey ? 7 : 1),
    ArrowDown: () => shift(e.shiftKey ? -7 : -1),
    ArrowLeft: () => move(-1),
    ArrowRight: () => move(1),
    Backspace: erase, Delete: erase,
    '+': () => alter(1, true), '=': () => alter(1, true), '#': () => alter(1, true),
    '-': () => alter(-1, true),
    ...(trio && { v: () => selectVoice() }), // the same bar in your next voice
    ...(mixed && { 1: () => setLength(8), 0: writeRest, '.': setDot, t: setTie }),
    ...(mixed && { 2: () => setLength(4), 4: () => setLength(2), 8: () => setLength(1) }),
  };
  if (!onButton) {
    actions[' '] = () => (e.shiftKey && state.playing === null ? startPlaying(playFrom()) : togglePlaying());
    actions.Enter = () => (guided() ? !$('#next').disabled && next() : !finding() ? runCheck() : !drill.asking && sayHere());
  }
  const action = actions[e.key] ?? (/^[a-g]$/i.test(e.key) ? () => writeLetter(e.key.toUpperCase()) : null);
  if (!action || (state.view !== 'mine' && !['ArrowLeft', 'ArrowRight', ' '].includes(e.key))) return;
  e.preventDefault();
  action();
});
// After a click on a button, Enter and Space belong to the exercise again. A menu or a text field keeps the focus while
// you use it: without it an iPhone closes the list or the keyboard at once. A menu gives it back when you have chosen.
let pressed = false; // chosen with the mouse or a finger, not with the keys
addEventListener('pointerdown', () => (pressed = true), true);
addEventListener('keydown', () => (pressed = false), true);
document.addEventListener('click', (e) => {
  const field = document.activeElement?.matches('select, textarea, input:not([type=checkbox], [type=range])');
  if (e.detail > 0 && !field && e.target.closest('button, input, summary, label')) document.activeElement?.blur();
});
document.addEventListener('change', (e) => { if (pressed && e.target.matches('select')) e.target.blur(); });
$('#show-top').onclick = () => showTop(!document.body.classList.contains('top-open'));
for (const query of [narrow, sideways]) query.addEventListener('change', () => { placeTools(); drawControls(); });
placeTools();

// The two menus close with Escape or a click anywhere else.
document.addEventListener('click', (e) => $$('.popup').forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.popup').forEach((menu) => (menu.open = false)); });

// ------------------------------------------------------------------------ MIDI

function fillMidiList() {
  const inputs = midiInputs();
  const chosen = pickInput(inputs, settings.midiName);
  $('#midi').replaceChildren(
    new Option(inputs.length ? t('midiOff') : t('midiNone'), ''),
    ...inputs.map((i) => new Option(i.name, i.id)),
  );
  $('#midi').value = settings.midiName === null ? '' : chosen?.id ?? '';
  useMidi();
}
function useMidi() {
  listenTo(midiInputs().find((i) => i.id === $('#midi').value), (midi) => writeMidi(midi, true));
}
async function startMidi() {
  if (!midiSupported()) return notify(t('midiUnsupported'));
  try {
    await connectMidi(fillMidiList);
  } catch {
    return notify(t('midiDenied'));
  }
  keep({ midi: true });
  $('#midi-connect').hidden = true;
  $('#midi').hidden = false;
  fillMidiList();
}
$('#midi-connect').onclick = startMidi;
$('#midi').onchange = () => {
  const chosen = midiInputs().find((i) => i.id === $('#midi').value);
  keep({ midiName: chosen ? chosen.name : null }); // null means: switched off on purpose
  useMidi();
};

// ----------------------------------------------------------------------- start

await startPage(ui, () => drawScore());
getReady(settings.sound); // so that the first note doesn't have to wait for it
if ((ex.answerBy || drill?.lineBy) && !ex.versions) $('[data-view=fux]').textContent = ex.answerBy ?? t('drillCorrected');
$('#title').textContent = titleOf(chosen);
document.title = titleOfPage(chosen);
drawPath(chosen);
$('#source').textContent = sourceOf(chosen);
if (switches) $('[data-voice=both]').textContent = t('all');
if (drill?.list) $('[data-view=draft]').textContent = t('mistakes');
drawPlay();
openFirstEmpty();
showStaves();
let resizing, turned = false;
sideways.addEventListener('change', () => (turned = true));
addEventListener('resize', () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => {
    placeSpeed();
    drawScore();
    if (turned) { score.turnTo(state.selected); showStaves(); }
    turned = false;
  }, 100);
});
// Sideways the score fills the height that is left. That changes when the piano folds.
new ResizeObserver(() => sideways.matches && box.clientHeight && drawScore()).observe(box);
if (settings.midi && midiSupported()) startMidi();
