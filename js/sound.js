// Plays the recorded notes in sounds/. An instrument is loaded only when it is first needed.

import { deviceKind, standalone } from './install.js';
import { CHANNEL } from './build.js';

// Quarter notes in a minute, the number that you see. What is kept is the number of beats: a beat is a half note, and in a chorale
// a quarter. So one setting suits both, and a speed that somebody chose earlier still sounds the same.
export const quarters = (beats, chorale) => (chorale ? beats : beats * 2);

let audio; // the browser's audio engine, started by the first click or key press
let master;
let speaker; // only in a Safari app on a Mac: a hidden player that the sound goes through
const instruments = {}; // name -> promise of [{ midi, buffer, start, skipped }]
let index; // the list of files, from sounds/sounds.json
const history = []; // the last notes that were planned and silenced, for js/recorder.js
let ringing = new Set(); // the notes that sound or are still to come

const safariApp = () => standalone() && deviceKind().system === 'mac' && navigator.vendor.startsWith('Apple');

function engine() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createDynamicsCompressor();
    // Installed on a Mac from Safari, the app was silent while the same page in Safari was not. Safari is known to
    // lose what goes straight to the loudspeakers, and to play the same sound through a media element.
    if (safariApp()) {
      const stream = audio.createMediaStreamDestination();
      master.connect(stream);
      speaker = new Audio();
      speaker.srcObject = stream.stream;
    } else master.connect(audio.destination);
    // Only where the wrong notes are heard: in Safari and its apps. In Firefox a test once froze with the recorder loaded.
    if (CHANNEL === 'beta' && navigator.vendor?.startsWith('Apple')) import('./recorder.js').then((r) => r.record(audio, master, history)).catch(() => {}); // the sound does without it
  }
  if (audio.state !== 'running') audio.resume();
  if (speaker?.paused) { // also after the pause key on the keyboard
    speaker.play().catch((error) => {
      if (error.name === 'AbortError' || !speaker) return;
      speaker = null;
      master.disconnect();
      master.connect(audio.destination);
    });
  }
  keepGoing();
  return audio;
}

// Safari can say that it is playing while its clock stands still. Only stopping and starting again helps.
let watching = false;
async function keepGoing() {
  if (watching) return;
  watching = true;
  const before = audio.currentTime;
  await new Promise((done) => setTimeout(done, 500));
  if (audio.state === 'running' && audio.currentTime === before) {
    await audio.suspend().catch(() => {});
    audio.resume().catch(() => {});
  }
  watching = false;
}

// The clock has to run before notes are put on it: a phone may need a moment for that after a pause.
const running = () => (audio.state === 'running' ? null : Promise.race([audio.resume(), new Promise((done) => setTimeout(done, 600))]).catch(() => {}));

const isPipe = (name) => name === 'organ' || name === 'recorder';

// Find where the note really starts. Safari leaves a moment in front of an MP3 file with a faint trace of the sound that follows, up
// to 11% of its strength. A string is loud at once, so there anything fainter is skipped. A pipe begins softly.
function findStart(buffer, pipe) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const first = data.findIndex((x) => Math.abs(x) > peak * (pipe ? 0.02 : 0.13));
  return Math.max(0, first / buffer.sampleRate - (pipe ? 0.004 : 0.0005));
}

// A pipe needs a moment to find its pitch: the lowest of the organ begin up to a semitone too high, the lowest of the recorder an
// octave. sounds/sounds.json says for each file how many seconds pass until it is within 12 cents and close to its full
// strength. Playing begins there, with a short rise so that it doesn't click.
const RISE = 0.012, STRING_RISE = 0.001;

// How long a note takes to die away. If it is too long, you hear it through the beginning of the next note.
const dying = (name) => (isPipe(name) ? 0.05 : 0.08);

async function fetchOk(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url + ' ' + answer.status);
  return answer;
}

export function loadInstrument(name) {
  engine();
  instruments[name] ??= (async () => {
    index ??= await (await fetchOk('sounds/sounds.json')).json();
    return Promise.all(index[name].map(async ([file, midi, skip = 0]) => {
      const bytes = await (await fetchOk(`sounds/${name}/${file}`)).arrayBuffer();
      const buffer = await audio.decodeAudioData(bytes);
      return { midi, buffer, start: findStart(buffer, isPipe(name)) + skip, skipped: skip > 0 };
    }));
  })().catch((error) => {
    delete instruments[name]; // so that the next click tries again
    throw error;
  });
  return instruments[name];
}

// notes: [{ midi, at, length }] in seconds from now.
// If something silences them while the instrument still loads, they never sound.
let silenced = 0; // how often
export async function playNotes(name, notes) {
  const before = silenced;
  const samples = await loadInstrument(name);
  await running();
  if (silenced !== before) return;
  const now = audio.currentTime + 0.05;
  for (const { midi, at, length } of notes) playOne(name, samples, midi, now + at, now + at + length);
}

// begin and end: on the clock of the audio engine.
function playOne(name, samples, midi, begin, end) {
  const best = samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
  const source = audio.createBufferSource();
  source.buffer = best.buffer;
  source.playbackRate.value = 2 ** ((midi - best.midi) / 12); // play it faster or slower to tune it
  const volume = audio.createGain();
  volume.gain.setValueAtTime(0, begin);
  volume.gain.linearRampToValueAtTime(0.5, begin + (best.skipped ? RISE : STRING_RISE));
  volume.gain.setValueAtTime(0.5, end);
  volume.gain.linearRampToValueAtTime(0, end + dying(name));
  source.connect(volume).connect(master);
  source.start(begin, best.start);
  source.stop(end + 0.2);
  const one = { name, midi, begin, end, source, volume };
  ringing.add(one);
  note({ name, midi, sample: best.midi, tuned: source.playbackRate.value, from: best.start, begin, end });
  source.onended = () => ringing.delete(one);
}

function note(what) {
  history.push({ now: audio.currentTime, page: Math.round(performance.now()), ...what });
  if (history.length > 300) history.shift();
}

function fadeOut({ source, volume, begin }) {
  // Not begun yet, or the clock stands still: without this, you would hear it for a moment at the start of what comes next.
  if (begin > audio.currentTime || audio.state !== 'running') {
    volume.disconnect();
    source.stop();
    return;
  }
  volume.gain.cancelScheduledValues(0);
  volume.gain.setTargetAtTime(0, audio.currentTime, 0.03);
  source.stop(audio.currentTime + 0.2);
}

export function silence() {
  silenced += 1;
  if (ringing.size) note({ silenced: ringing.size });
  ringing.forEach(fadeOut);
  ringing = new Set();
}

// Whatever is playing goes on with another instrument, at the same place. Until that is loaded you hear the old one.
let wanted;
export async function changeInstrument(name) {
  wanted = name;
  const samples = await loadInstrument(name);
  if (wanted !== name) return; // another one was chosen in the meantime
  const now = audio.currentTime + 0.02;
  for (const one of [...ringing]) {
    if (one.name === name || one.end < now + 0.15) continue; // a note that is nearly over may finish
    fadeOut(one);
    ringing.delete(one);
    playOne(name, samples, one.midi, Math.max(one.begin, now), one.end);
  }
}

// Loads the instrument that is chosen, also when that changes while it loads.
export async function loadChosen(settings) {
  let name;
  do await loadInstrument(name = settings.sound); while (name !== settings.sound);
  await running();
}

// After a choice in a list of sounds. If the new one can't be loaded, the old one stays. Returns whether it worked.
export async function chooseSound(settings, name) {
  const before = settings.sound;
  settings.sound = name;
  try { await changeInstrument(name); } catch {
    if (settings.sound === name) settings.sound = before;
    return false;
  }
  return true;
}

// Notes that are held over the bar line sound as one. ties[i]: note i is the note before it, held.
export function joinTies(notes, ties) {
  const joined = [];
  notes.forEach((n, i) => {
    if (n && ties[i] && joined.length) joined.at(-1).length += n.length;
    else if (n) joined.push({ ...n });
  });
  return joined;
}

// When a place comes, in whole notes from the beginning of the first bar.
const timeIn = ({ bar, at }) => bar + at;

// What a line sounds like from a moment on: { midi, at, length }[]. What is still sounding then is played from there on.
export function notesFrom(start, line, slots, ties = [], timeOf = timeIn) {
  const cut = slots.map((slot, i) => {
    const begin = Math.max(timeOf(slot), start), end = timeOf(slot) + slot.length;
    return line[i] && end > begin ? { midi: line[i].midi, at: begin - start, length: end - begin } : null;
  });
  return joinTies(cut, cut.map((_, i) => ties[i] && Boolean(cut[i - 1])));
}

// The places where something new begins, in whichever voice, from left to right. timeOf(i) says when.
export const newPlaces = (count, timeOf) => Array.from({ length: count }, (_, i) => i).sort((a, b) => timeOf(a) - timeOf(b)).filter((i, k, all) => !k || timeOf(i) > timeOf(all[k - 1]));
