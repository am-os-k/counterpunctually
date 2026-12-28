// How notes are handed to the browser's audio engine, with an engine that only writes down what it is asked. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const played = [];
const part = (more) => ({ connect: (next) => next, disconnect() { this.cut = true; }, ...more });
class Engine {
  state = 'running';
  currentTime = 0;
  destination = part();
  constructor() { Engine.last = this; }
  createDynamicsCompressor() { return part(); }
  createGain() {
    const steps = [];
    const note = (kind) => (value, at) => steps.push([kind, value, at]);
    return this.gain = part({ steps, gain: { setValueAtTime: note('set'), linearRampToValueAtTime: note('ramp'), setTargetAtTime: note('fade'), cancelScheduledValues() {} } });
  }
  createBufferSource() {
    const source = part({ playbackRate: {}, start: (at, from) => { Object.assign(source, { at, from }); }, stop: (at) => { source.end = at; } });
    source.connect = (volume) => { source.volume = volume; return volume; };
    played.push(source);
    return source;
  }
  decodeAudioData() { return { sampleRate: 1000, getChannelData: () => new Float32Array([1, 1]) }; }
  resume() {}
  async suspend() {}
}
globalThis.window = { AudioContext: Engine };
globalThis.matchMedia = () => ({ matches: false });
globalThis.fetch = async (path) => new Response(readFileSync(new URL('../' + path, import.meta.url)));
const { playNotes, silence } = await import('../js/sound.js');

test('a low organ note begins where the pipe has found its pitch, and rises from nothing', async () => {
  played.length = 0;
  await playNotes('organ', [{ midi: 36, at: 0, length: 1 }]);
  assert.equal(played[0].from, 0.27);
  assert.deepEqual(played[0].volume.steps[0].slice(0, 2), ['set', 0]);
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }]);
  assert.equal(played[1].from, 0);
  assert.equal(played[1].volume.steps[1][2] - played[1].volume.steps[0][2] < 0.002, true);
});

test('stopping lets the note that sounds die away, and the ones after it never begin', async () => {
  silence();
  played.length = 0;
  Engine.last.currentTime = 0;
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }, { midi: 62, at: 1, length: 1 }]);
  Engine.last.currentTime = 1; // the second begins at 1.05
  silence();
  assert.equal(played[0].volume.steps.at(-1)[0], 'fade');
  assert.ok(!played[0].volume.cut);
  assert.ok(played[1].volume.cut);
});

test('a note that waits for its instrument is not heard when another one takes its place', async () => {
  played.length = 0;
  Engine.last.currentTime = 2;
  const first = playNotes('harpsichord', [{ midi: 60, at: 0, length: 1 }]); // begins to load
  silence();
  const second = playNotes('harpsichord', [{ midi: 72, at: 0, length: 1 }]);
  await Promise.all([first, second]);
  assert.equal(played.length, 1);
  assert.equal(played[0].playbackRate.value, 2 ** ((72 - 72.004) / 12));
});

test('after a pause in which the clock stood still, the old note does not come back', async () => {
  silence();
  played.length = 0;
  await playNotes('piano', [{ midi: 60, at: 0, length: 1 }]);
  Engine.last.currentTime = 2.5;
  Engine.last.state = 'interrupted';
  silence();
  Engine.last.state = 'running';
  assert.ok(played[0].volume.cut);
});

test('the saved sound keeps its place when something was skipped, and has the plan at its end', async () => {
  const { wav } = await import('../js/recorder.js');
  const view = new DataView(wav([{ from: 10, sound: Float32Array.of(1, 0) }, { from: 14, sound: Float32Array.of(-1) }], 10, 5, 48000, { a: 1 }));
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => view.getInt16(44 + i * 2, true)), [32767, 0, 0, 0, -32767]);
  assert.equal(view.getUint32(4, true), view.byteLength - 8);
  assert.equal(new TextDecoder().decode(new Uint8Array(view.buffer, 62, view.getUint32(58, true))), '{"a":1}');
});
