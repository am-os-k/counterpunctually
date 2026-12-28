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

test('ready mixed: each note begins at its moment, tuned, and dies away', async () => {
  const { mix } = await import('../js/mixed.js');
  const rate = 1000, data = Float32Array.from({ length: 1000 }, (_, i) => i / 1000); // rises evenly, so that the value says the place
  const part = { data, start: 0.1, tuned: 2, at: 0, length: 0.2, rise: 0.001, dying: 0.08 };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a}, not ${b}`);
  const one = mix([part], rate);
  assert.ok(one.slice(0, 51).every((x) => x === 0), 'silence first');
  near(one[150], 0.35 * 0.3); // after 0.1 s: 0.1 + 2 * 0.1 into the recording
  near(one[290], 0.35 * 0.58 / 2); // half of the dying
  assert.ok(one.slice(330).every((x) => x === 0));
  const two = mix([part, { ...part, at: 0.5 }], rate);
  near(two[650], one[150]);
  near(mix([part, part], rate)[150], 2 * one[150]);
  near(mix([{ ...part, length: 5 }], rate).at(-1), 0); // longer than the recording
  assert.ok(mix([], rate).every((x) => x === 0));
});

test('ready mixed: too loud a sound becomes softer as a whole', async () => {
  const { wav } = await import('../js/mixed.js');
  const values = (sound) => [...new Int16Array(wav(Float32Array.from(sound), 44100), 44)];
  assert.deepEqual(values([0.5, -0.25]), [16383, -8191]);
  assert.deepEqual(values([1.9, -0.95]), [31128, -15564]);
  assert.equal(new DataView(wav(new Float32Array(3), 44100)).getUint32(40, true), 6);
});
