// Plays the recorded notes in sounds/. An instrument is loaded only when it is first needed.

import { deviceKind, standalone } from './install.js';

let audio; // the browser's audio engine, started by the first click or key press
let master;
let speaker; // only in a Safari app on a Mac: a hidden player that the sound goes through
const instruments = {}; // name -> promise of [{ midi, buffer, start }]
let index; // the list of files, from sounds/sounds.json
let ringing = new Set();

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

// MP3 files begin with a moment of silence. Find where the note really starts.
function findStart(buffer) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const first = data.findIndex((x) => Math.abs(x) > peak * 0.02);
  return Math.max(0, first / buffer.sampleRate - 0.004);
}

async function fetchOk(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url + ' ' + answer.status);
  return answer;
}

export function loadInstrument(name) {
  engine();
  instruments[name] ??= (async () => {
    index ??= await (await fetchOk('sounds/sounds.json')).json();
    return Promise.all(index[name].map(async ([file, midi]) => {
      const bytes = await (await fetchOk(`sounds/${name}/${file}`)).arrayBuffer();
      const buffer = await audio.decodeAudioData(bytes);
      return { midi, buffer, start: findStart(buffer) };
    }));
  })().catch((error) => {
    delete instruments[name]; // so that the next click tries again
    throw error;
  });
  return instruments[name];
}

// notes: [{ midi, at, length }] in seconds from now.
export async function playNotes(name, notes) {
  const samples = await loadInstrument(name);
  const now = audio.currentTime + 0.05;
  for (const { midi, at, length } of notes) {
    const best = samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const source = audio.createBufferSource();
    source.buffer = best.buffer;
    source.playbackRate.value = 2 ** ((midi - best.midi) / 12); // play it faster or slower to tune it
    const volume = audio.createGain();
    const begin = now + at;
    volume.gain.setValueAtTime(0.5, begin);
    volume.gain.setValueAtTime(0.5, begin + length);
    volume.gain.linearRampToValueAtTime(0, begin + length + 0.15);
    source.connect(volume).connect(master);
    source.start(begin, best.start);
    source.stop(begin + length + 0.2);
    ringing.add({ source, volume });
    source.onended = () => ringing.forEach((r) => r.source === source && ringing.delete(r));
  }
}

export function silence() {
  for (const { source, volume } of ringing) {
    volume.gain.cancelScheduledValues(0);
    volume.gain.setTargetAtTime(0, audio.currentTime, 0.03);
    source.stop(audio.currentTime + 0.2);
  }
  ringing = new Set();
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
