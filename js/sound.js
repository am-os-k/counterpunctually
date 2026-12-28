// Plays the recorded notes in sounds/. An instrument is loaded only when it is first needed.

import { mix, wav } from './mixed.js';

// Quarter notes in a minute, the number that you see. What is kept is the number of beats: a beat is a half note, and in a chorale
// a quarter. So one setting suits both, and a speed that somebody chose earlier still sounds the same.
export const quarters = (beats, chorale) => (chorale ? beats : beats * 2);

let audio; // the browser's audio engine, started by the first click or key press
let master;
const instruments = {}; // name -> promise of [{ midi, buffer, start, skipped }]
let index; // the list of files, from sounds/sounds.json
let ringing = new Set(); // the notes that sound or are still to come

// What Safari and its apps play live sometimes begins at a wrong pitch and then jumps to the right one, although the app hands over the
// right notes. So there the notes are mixed first, and the result is played like any sound file.
const READY_MIXED = Boolean(globalThis.navigator?.vendor?.startsWith('Apple'));
const RATE = 44100; // of the files in sounds/
let speaker; // plays what is ready mixed. speaker.notes: what that is, { name, midi, at, length }[]
let unlocked = false;

function engine() {
  if (READY_MIXED) return readyMixed();
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createDynamicsCompressor();
    master.connect(audio.destination);
  }
  if (audio.state !== 'running') audio.resume();
  return audio;
}

// Safari lets a player begin only in answer to a click. This silence does, and after it the player may begin at any time.
function readyMixed() {
  if (!audio) {
    audio = new OfflineAudioContext(1, 1, RATE); // only opens the files
    speaker = new Audio();
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // on a phone: like a game, not like a music app
  }
  if (!unlocked && speaker.paused) playFile([], []).then(() => (unlocked = true), () => {});
  return audio;
}

async function playFile(parts, notes) {
  URL.revokeObjectURL(speaker.src);
  speaker.src = URL.createObjectURL(new Blob([wav(mix(parts, RATE), RATE)], { type: 'audio/wav' }));
  speaker.notes = notes;
  try { await speaker.play(); } catch (error) {
    if (error.name !== 'AbortError') throw error; // that one says: something else plays now, or it was stopped
  }
}

function playMixed(name, samples, notes) {
  return playFile(notes.map(({ midi, at, length }) => {
    const { buffer, start, skipped, midi: recorded } = nearest(samples, midi);
    return { data: buffer.getChannelData(0), start, tuned: 2 ** ((midi - recorded) / 12), at, length, rise: skipped ? RISE : STRING_RISE, dying: dying(name) };
  }), notes.map((n) => ({ ...n, name })));
}

const nearest = (samples, midi) => samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));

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
// If something silences them while the instrument still loads, they never sound. It is done when they begin to sound.
let silenced = 0; // how often
export async function playNotes(name, notes) {
  const before = silenced;
  const samples = await loadInstrument(name);
  if (!READY_MIXED) await running();
  if (silenced !== before) return;
  if (READY_MIXED) return playMixed(name, samples, notes);
  const now = audio.currentTime + 0.05;
  for (const { midi, at, length } of notes) playOne(name, samples, midi, now + at, now + at + length);
}

// begin and end: on the clock of the audio engine.
function playOne(name, samples, midi, begin, end) {
  const best = nearest(samples, midi);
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
  source.onended = () => ringing.delete(one);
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
  if (speaker) {
    speaker.pause();
    speaker.notes = [];
  }
  ringing.forEach(fadeOut);
  ringing = new Set();
}

// Whatever is playing goes on with another instrument, at the same place. Until that is loaded you hear the old one.
let wanted;
export async function changeInstrument(name) {
  wanted = name;
  const samples = await loadInstrument(name);
  if (wanted !== name) return; // another one was chosen in the meantime
  if (READY_MIXED) {
    const here = speaker.currentTime, left = speaker.notes.filter((n) => n.at + n.length > here + 0.15);
    if (!left.length || left[0].name === name) return;
    return playMixed(name, samples, left.map((n) => ({ midi: n.midi, at: Math.max(0, n.at - here), length: n.length - Math.max(0, here - n.at) })));
  }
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
  if (!READY_MIXED) await running();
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
