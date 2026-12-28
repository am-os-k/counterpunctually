// Plays a piece with a mark that moves along, and has the controls for the speed and the sound. Exercises, lessons and quizzes
// all play through this. One piece plays at a time: what began before it stops. The notes themselves come from js/sound.js.

import { $$ } from './page.js';
import { t } from './content.js';
import { settings, keep } from './settings.js';
import { playNotes, silence, loadChosen, chooseSound, quarters } from './sound.js';

let current = null; // the piece that is playing, or about to

export function stopPlaying() {
  const before = current;
  current = null;
  before?.timers.forEach(clearTimeout);
  silence();
  before?.stopped();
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
//   chorale              its beat is a quarter note
export async function play({ notes, steps, show, end, ended = stopPlaying, stopped, again, loaded = () => {}, failed = () => {}, chorale = false }) {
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
  const length = 240 / quarters(settings.bpm, chorale); // of a whole note, in seconds
  try { await playNotes(settings.sound, notes().map((n) => ({ midi: n.midi, at: n.at * length, length: n.length * length }))); } catch { return fail(); }
  if (current !== piece) return;
  const later = (at, run) => piece.timers.push(setTimeout(run, at * length * 1000));
  for (const { place, at } of steps) later(at, () => show(place));
  later(end, ended);
}

// ------------------------------------------------------- speed and sound

// label: with a slider and a text in it. There can be several on a page, which move together.
export function speedControl(label, chorale) {
  const [slider, text] = label.children;
  slider.setAttribute('aria-label', t('tempo'));
  label.show = () => {
    slider.value = settings.bpm;
    text.textContent = t('bpm', { bpm: quarters(settings.bpm, chorale) });
    slider.setAttribute('aria-valuetext', text.textContent);
  };
  slider.oninput = () => {
    settings.bpm = Number(slider.value);
    label.show();
    $$('.tempo').forEach((other) => other.show());
  };
  slider.onchange = () => { keep({ bpm: settings.bpm }); playAgain(); };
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
