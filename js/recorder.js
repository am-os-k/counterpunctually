// Only in the beta, in Safari and its apps: keeps the last half minute of sound on this device, so that a wrong note can be looked into afterwards. Nothing is
// sent anywhere. The button saves a sound file (WAV) that anybody can play, with a list of what was planned at its end.
// js/sound.js loads this file after the first sound.

import { $, el, giveFile } from './page.js';
import { t } from './content.js';
import { BUILD } from './build.js';

const SECONDS = 30;

// Runs beside the page, in the browser's audio engine, so that a busy page can't disturb it.
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.kept = new Float32Array(4096); this.count = 0; }
  process([[sound]]) {
    if (!this.count) this.from = currentFrame;
    if (this.from + this.count !== currentFrame) this.give(); // something was skipped
    if (sound) this.kept.set(sound, this.count);
    this.count += 128;
    if (this.count === this.kept.length) this.give();
    return true;
  }
  give() {
    this.port.postMessage({ from: this.from, sound: this.kept.slice(0, this.count) });
    this.kept.fill(0);
    this.count = 0;
    this.from = currentFrame;
  }
});`;

// history: what js/sound.js has done, the newest last.
export async function record(audio, output, history) {
  // Firefox can load the part below only once its sound runs, and reports an error if the page is left while it waits.
  while (!audio.currentTime) await new Promise((done) => setTimeout(done, 20));
  const file = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
  await audio.audioWorklet.addModule(file);
  URL.revokeObjectURL(file);
  const tap = new AudioWorkletNode(audio, 'tap', { channelCount: 1, channelCountMode: 'explicit' });
  const pieces = []; // { from, sound }, from: counted in samples on the clock of the audio engine
  tap.port.onmessage = ({ data }) => {
    pieces.push(data);
    while (pieces[0].from < data.from - SECONDS * audio.sampleRate) pieces.shift();
  };
  output.connect(tap).connect(audio.destination); // it gives silence, but only what is connected runs
  const button = el('button', 'wrong-sound', t('wrongSound'));
  const clocks = []; // the clock of the audio engine beside that of the page
  setInterval(() => {
    clocks.push([Math.round(performance.now()), audio.currentTime, audio.state, audio.outputLatency]);
    if (clocks.length > SECONDS * 5) clocks.shift();
    place(button);
  }, 200);

  button.title = t('wrongSoundWhy');
  button.onclick = () => {
    if (!pieces.length) return;
    const start = pieces[0].from, last = pieces.at(-1);
    const about = {
      build: BUILD, page: location.pathname + location.search, browser: navigator.userAgent, rate: audio.sampleRate, baseLatency: audio.baseLatency,
      start: start / audio.sampleRate, pressed: [Math.round(performance.now()), audio.currentTime], history, clocks,
    };
    giveFile(new File([wav(pieces, start, last.from + last.sound.length - start, audio.sampleRate, about)], `wrong-note-${new Date().toISOString().slice(0, 19).replace(/\D/g, '-')}.wav`, { type: 'audio/wav' }));
  };
  document.body.append(button);
}

// In an exercise it stands in the lower corner of the explanation, where it covers no piano keys. Elsewhere in the corner of the page.
function place(button) {
  const panel = $('#panel')?.getBoundingClientRect(), bar = $('.input-bar')?.getBoundingClientRect();
  if (!panel?.height) return;
  const foot = Math.min(panel.bottom, innerHeight, bar?.height ? bar.top : Infinity);
  button.style.bottom = Math.max(8, innerHeight - foot + 6) + 'px';
  button.style.right = Math.max(8, innerWidth - panel.right + 6) + 'px';
}

// What was skipped stays silent.
export function wav(pieces, start, length, rate, about) {
  const text = new TextEncoder().encode(JSON.stringify(about)), extra = text.length + (text.length % 2);
  const bytes = new ArrayBuffer(44 + length * 2 + 8 + extra), view = new DataView(bytes);
  const word = (at, letters) => [...letters].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, length * 2, true);
  for (const { from, sound } of pieces) {
    sound.forEach((x, i) => view.setInt16(44 + (from - start + i) * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  }
  const end = 44 + length * 2;
  word(end, 'plan'); view.setUint32(end + 4, text.length, true);
  new Uint8Array(bytes, end + 8).set(text);
  return bytes;
}
