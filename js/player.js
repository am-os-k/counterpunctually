// Plays a piece with a mark that moves along, and has the controls for the speed and the sound. Exercises, lessons and quizzes
// all play through this. One piece plays at a time: what began before it stops. The notes themselves come from js/sound.js.

import { $$, el } from './page.js';
import { t, ui } from './content.js';
import { settings, keep } from './settings.js';
import { bpmOf, unitOf, chooseBpm, keepBpm } from './tempo.js';
import { playNotes, silence, loadChosen, chooseSound } from './sound.js';

let current = null; // the piece that is playing, or about to

export function stopPlaying() {
  const before = current;
  current = null;
  before?.timers.forEach(clearTimeout);
  silence();
  before?.stopped();
}

const icon = (shape) => {
  const box = el('span', 'icon');
  box.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>`;
  return box;
};

export function stopButton(stop) {
  stop.replaceChildren(icon('<path d="M3 3h10v10H3z"/>'));
  stop.setAttribute('aria-label', ui.stop);
  stop.title = ui.stop;
  return stop;
}

// The play button and the stop button beside it. While something plays, the first one pauses, and after a pause it goes on.
// state: "idle", "playing" or "paused". word: written beside the triangle before anything has played.
export function showTransport(play, stop, state, word = '') {
  const playing = state === 'playing', label = playing ? ui.pause : state === 'paused' ? ui.resume : ui.play;
  play.replaceChildren(playing ? icon('<path d="M3.5 3h3.5v10H3.5zM9 3h3.5v10H9z"/>') : '▶', ...(word && state === 'idle' ? [el('span', 'word', ' ' + word)] : []));
  play.setAttribute('aria-label', label);
  play.title = label;
  stop.hidden = state === 'idle';
}

// After a change of speed: the piece goes on from where it is.
export const playAgain = () => current?.again();

// All times are in whole notes from the moment that you hear first.
//   notes()              what sounds: { midi, at, length }[], asked for when the sound has loaded
//   steps, show(place)   when the mark comes to each place: { place, at }[]
//   end, ended()         when it is over, and what happens then. Without "ended" it stops
//   stopped()            it stopped, by itself or because something else begins
//   again()              plays on from the place where it is now
//   loaded(), failed()   the sound is there, or can't be loaded
//   speed                how fast, see js/tempo.js
export async function play({ notes, steps, show, end, ended = stopPlaying, stopped, again, loaded = () => {}, failed = () => {}, speed }) {
  if (current) stopPlaying();
  const piece = current = { timers: [], stopped, again };
  const fail = () => {
    if (current !== piece) return;
    stopPlaying();
    failed();
  };
  try { await loadChosen(settings); } catch { return fail(); }
  loaded();
  if (current !== piece) return; // stopped while loading
  const length = 240 / bpmOf(speed); // of a whole note, in seconds
  try { await playNotes(settings.sound, notes().map((n) => ({ midi: n.midi, at: n.at * length, length: n.length * length }))); } catch { return fail(); }
  if (current !== piece) return;
  const later = (at, run) => piece.timers.push(setTimeout(run, at * length * 1000));
  for (const { place, at } of steps) later(at, () => show(place));
  later(end, ended);
}

// ------------------------------------------------------- speed and sound

// label: with a slider and a text in it. There can be several on a page, which move together.
export function speedControl(label, speed) {
  const [slider, text] = label.children;
  slider.setAttribute('aria-label', t('tempo'));
  label.show = () => {
    slider.value = bpmOf(speed) / unitOf(speed);
    text.textContent = t('bpm', { bpm: bpmOf(speed) });
    slider.setAttribute('aria-valuetext', text.textContent);
  };
  slider.oninput = () => {
    chooseBpm(speed, Number(slider.value) * unitOf(speed));
    label.show();
    $$('.tempo').forEach((other) => other.show());
  };
  slider.onchange = () => { keepBpm(speed); playAgain(); };
  label.show();
  return label;
}

// list: a menu with the sounds.
export function soundControl(list, { chosen = () => {}, failed = () => {} } = {}) {
  list.value = settings.sound;
  list.onchange = async () => {
    const worked = await chooseSound(settings, list.value);
    for (const each of [list, ...$$('select.sound')]) each.value = settings.sound;
    if (!worked) return failed();
    keep({ sound: settings.sound });
    chosen();
  };
  return list;
}
