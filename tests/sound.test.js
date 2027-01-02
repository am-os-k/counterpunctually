// How notes are mixed and played, with a mixer and a player that only write down what they are asked. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveObjectURL } from 'node:buffer';
import { markAt } from '../js/sound.js';

let mixed = []; // the notes of the last mix
let slow = null; // a promise that the mixer waits for
const part = (more) => ({ connect: (next) => next, ...more });
globalThis.OfflineAudioContext = class {
  destination = part();
  constructor(channels, length, rate) { Object.assign(this, { length, rate, notes: [] }); }
  createDynamicsCompressor() { return part(); }
  createGain() {
    const steps = [], note = (kind) => (value, at) => steps.push([kind, value, at]);
    return part({ steps, gain: { setValueAtTime: note('set'), linearRampToValueAtTime: note('ramp') } });
  }
  createBufferSource() {
    const source = part({ playbackRate: {}, start: (at, from) => { Object.assign(source, { at, from }); }, stop: (at) => { source.end = at; } });
    source.connect = (volume) => { source.volume = volume; return volume; };
    this.notes.push(source);
    return source;
  }
  async startRendering() {
    await slow;
    if (this.notes[0]?.from !== undefined) mixed = this.notes; // not the last step, which has all of it as one
    return { getChannelData: () => new Float32Array(this.length) };
  }
  createBuffer(channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
  decodeAudioData() { return { sampleRate: 1000, getChannelData: () => new Float32Array([1, 1]) }; }
};
let player;
globalThis.Audio = class {
  paused = true; src = ''; currentTime = 0; begun = [];
  constructor() { player = this; }
  async play() { this.paused = false; this.begun.push({ src: this.src, seconds: (resolveObjectURL(this.src).size - 44) / 88200 }); }
  pause() { this.paused = true; }
};
globalThis.fetch = async (path) => new Response(readFileSync(new URL('../' + path, import.meta.url)));
const { playNotes, silence, changeInstrument, wav } = await import('../js/sound.js');

test('a low organ note begins where the pipe has found its pitch, and rises from nothing', async () => {
  await playNotes('organ', [{ midi: 36, at: 0, length: 1 }]);
  assert.equal(mixed[0].from, 0.27);
  assert.deepEqual(mixed[0].volume.steps[0].slice(0, 2), ['set', 0]);
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }]);
  assert.equal(mixed[0].from, 0);
  assert.equal(mixed[0].volume.steps[1][2] - mixed[0].volume.steps[0][2] < 0.002, true);
});

test('a player that begins with a click may begin later too: a moment of silence comes first', () => {
  assert.equal(player.begun.length, 3); // the silence, the organ, the piano
  assert.equal(new Set(player.begun.map((b) => b.src)).size, 3);
});

test('stopping silences everything, also what is still to come', async () => {
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }, { midi: 62, at: 1, length: 1 }]);
  assert.deepEqual(mixed.map((n) => Math.round(n.at * 100)), [2, 102]);
  silence();
  assert.ok(player.paused);
});

test('a note that waits for its instrument, or for the mixer, is not heard when another one takes its place', async () => {
  for (const name of ['harpsichord', 'piano']) { // one is still to be loaded
    player.begun = [];
    let go;
    slow = new Promise((done) => (go = done));
    const first = playNotes(name, [{ midi: 60, at: 0, length: 1 }]);
    await new Promise((done) => setTimeout(done, 20));
    silence();
    const second = playNotes(name, [{ midi: 72, at: 0.5, length: 1 }]);
    go();
    await Promise.all([first, second]);
    slow = null;
    assert.equal(player.begun.length, 1);
    assert.equal(mixed[0].at, 0.52);
  }
});

test('another instrument goes on at the same place, but not after the end or after a stop', async () => {
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }, { midi: 62, at: 1, length: 1 }]);
  player.begun = [];
  player.currentTime = 0.7;
  await changeInstrument('organ');
  assert.ok(Math.abs(player.begun[0].seconds - (2.32 - 0.7)) < 0.001, 'the rest of it');
  player.currentTime = 0.2; // of the rest
  await changeInstrument('recorder');
  assert.ok(Math.abs(player.begun[1].seconds - (2.32 - 0.9)) < 0.001);
  assert.deepEqual(mixed.map((n) => Math.round(n.at * 100)), [2, 102]);
  await changeInstrument('recorder'); // it is that already
  silence();
  await changeInstrument('piano');
  assert.equal(player.begun.length, 2);
});

test('another instrument, chosen while the notes are still in the mixer, takes over too', async () => {
  let go;
  slow = new Promise((done) => (go = done));
  const first = playNotes('piano', [{ midi: 60, at: 0, length: 1 }]), other = changeInstrument('organ');
  await new Promise((done) => setTimeout(done, 20));
  player.begun = [];
  go();
  await Promise.all([first, other]);
  slow = null;
  assert.equal(player.begun.length, 2);
});

test('the sound file says how long it is, and holds the sound', () => {
  const bytes = wav(Float32Array.of(0.5, -1, 2)), view = new DataView(bytes.buffer);
  assert.equal(new TextDecoder().decode(bytes.subarray(0, 4)), 'RIFF');
  assert.equal(view.getUint32(4, true), bytes.length - 8);
  assert.equal(new TextDecoder().decode(bytes.subarray(8, 16)), 'WAVEfmt ');
  assert.deepEqual([20, 22, 32, 34].map((at) => view.getUint16(at, true)), [1, 1, 2, 16]);
  assert.deepEqual([24, 28, 40].map((at) => view.getUint32(at, true)), [44100, 88200, 6]);
  assert.deepEqual([44, 46, 48].map((at) => view.getInt16(at, true)), [16383, -32767, 32767]);
});

test('before the first note of the line the mark stands on the opening rest, not on that note', () => {
  const starts = [0.5, 1, 1.5], timeOf = (i) => starts[i];
  assert.deepEqual(markAt([0, 1, 2], timeOf, 0), { bar: 0, at: 0, length: 0.5 });
  assert.equal(markAt([0, 1, 2], timeOf, 0.5), 0);
  assert.equal(markAt([0, 1, 2], timeOf, 1.25), 1);
});
