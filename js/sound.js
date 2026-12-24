// Plays the recorded notes in sounds/. An instrument is loaded only when it is first needed.

let audio; // the browser's audio engine, started by the first click or key press
let master;
const instruments = {}; // name -> promise of [{ midi, buffer, start }]
let index; // the list of files, from sounds/sounds.json
let ringing = new Set();

function engine() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    master = audio.createDynamicsCompressor();
    master.connect(audio.destination);
  }
  if (audio.state !== 'running') audio.resume();
  return audio;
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
