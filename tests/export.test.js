// Saving a piece as a score or a MIDI file. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { toMidi, toMusicXml } from '../js/export.js';
import { note } from '../js/music.js';

// "D5/4" lasts a quarter, "D5/2." a dotted half. "~" in front: held on. "r/4" is a rest, "-/4" a place where nothing is written yet.
function voice(text, start = 0) {
  return text.split(' ').map((word) => {
    const [, tie, name, value, dot] = /^(~?)([^/]+)\/(\d+)(\.?)$/.exec(word), length = (dot ? 1.5 : 1) / Number(value);
    start += length;
    return { n: /^[r-]$/.test(name) ? null : note(name), rest: name === 'r', tied: Boolean(tie), start: start - length, length };
  });
}
const piece = (texts, more) => {
  const parts = texts.map((t, i) => ({ name: 'Voice ' + i, clef: 'treble', notes: voice(t, more?.begin) }));
  const { start, length } = parts[0].notes.at(-1);
  return { title: 'A & B', signature: 0, begin: 0, span: 1, end: start + length, beat: 1 / 2, bpm: 80, sound: 'piano', parts, ...more };
};

// The score again as words, one string for each bar of the first voice: "D5/4 r/2".
const TYPES = { whole: 1, half: 2, quarter: 4, eighth: 8, '16th': 16 };
function read(xml, part = 1) {
  const own = xml.split('<part id=')[part];
  return own.split('<measure ').slice(1).map((bar) => bar.split('<note>').slice(1).map((n) => {
    const is = (tag) => new RegExp(`<${tag}>([^<]*)<`).exec(n)?.[1];
    if (n.includes('<rest measure')) return 'rest';
    const name = is('step') ? is('step') + ({ 1: '#', '-1': 'b' }[is('alter')] ?? '') + is('octave') : 'r';
    return (n.includes('tied type="stop"') ? '~' : '') + name + (is('accidental') ? `(${is('accidental')})` : '') + '/' + TYPES[is('type')] + (n.includes('<dot/>') ? '.' : '');
  }).join(' '));
}
const durations = (xml) => xml.split('<measure ').slice(1).map((bar) => [...bar.matchAll(/<duration>(\d+)</g)].reduce((sum, m) => sum + Number(m[1]), 0));

// The notes and rests of a MIDI file: for each track [on or off, note, time in ticks].
function readMidi(bytes) {
  const tracks = [];
  let at = 14;
  while (at < bytes.length) {
    assert.equal(String.fromCharCode(...bytes.slice(at, at + 4)), 'MTrk');
    const end = at + 8 + new DataView(bytes.buffer).getUint32(at + 4), events = [], number = () => { let n = 0, b; do { b = bytes[at++]; n = n * 128 + (b & 127); } while (b & 128); return n; };
    let time = 0;
    for (at += 8; at < end;) {
      time += number();
      const status = bytes[at++];
      if (status === 255) { const kind = bytes[at++], size = number(); events.push(['meta', kind, time, [...bytes.slice(at, at + size)]]); at += size; } else if (status >> 4 === 12) at += 1;
      else { events.push([status >> 4 === 9 ? 'on' : 'off', bytes[at], time]); at += 2; }
    }
    assert.equal(at, end);
    assert.equal(events.at(-1)[1], 47, 'a track says where it ends');
    tracks.push(events);
  }
  return tracks;
}
const played = (events) => events.filter(([kind]) => kind !== 'meta');

test('notes of every length, rests and ties come into the score as they were written', () => {
  const line = 'r/2 A4/2 ~A4/4 D4/8 E4/8 F4/2. r/4 G4/4. F4/8 G4/4 r/4 D5/1';
  const xml = toMusicXml(piece([line.replace('F4/2. r/4', 'F4/2 G4/2. r/4'), 'D4/1 F4/1 E4/1 D4/1 D4/1']));
  assert.deepEqual(read(xml), ['r/2 A4/2', '~A4/4 D4/8 E4/8 F4/2', 'G4/2. r/4', 'G4/4. F4/8 G4/4 r/4', 'D5/1']);
  assert.deepEqual(read(xml, 2), ['D4/1', 'F4/1', 'E4/1', 'D4/1', 'D4/1']);
  assert.ok(durations(xml).every((d) => d === 64), 'every bar is full');
  assert.match(xml, /A &#38; B/);
});

test('what is not written yet is a rest', () => {
  assert.deepEqual(read(toMusicXml(piece(['-/4 A4/4 -/8 B4/8 -/4 -/1 D5/1']))), ['r/4 A4/4 r/8 B4/8 r/4', 'rest', 'D5/1']);
});

test('sharps and flats stand once in a bar, and not on a note that is held on', () => {
  const xml = toMusicXml(piece(['F#4/4 F#4/4 F4/4 F#4/4 F#4/2 G4/2 F4/2 F#4/2 ~F#4/2 F#4/2'], { signature: 0 }));
  assert.deepEqual(read(xml), ['F#4(sharp)/4 F#4/4 F4(natural)/4 F#4(sharp)/4', 'F#4(sharp)/2 G4/2', 'F4/2 F#4(sharp)/2', '~F#4/2 F#4(sharp)/2']);
  assert.deepEqual(read(toMusicXml(piece(['F#4/2 F4/2 Bb4/2 C5/2'], { signature: 1 }))), ['F#4/2 F4(natural)/2', 'Bb4(flat)/2 C5/2']);
});

test('sixteenths, three beats in a bar, and notes that go over a bar line', () => {
  const xml = toMusicXml(piece(['D5/16 E5/16 F5/8 G5/1 A5/4 B5/4'], { span: 3 / 4 }));
  assert.deepEqual(read(xml), ['D5/16 E5/16 F5/8 G5/2', '~G5/2 A5/4', 'B5/4']);
  assert.match(xml, /<beats>3<\/beats>/);
});

test('an upbeat is a short first bar, and in MIDI it waits for its beat', () => {
  const chorale = piece(['D5/4 C5/2 B4/4 A4/4'], { begin: 3 / 4, end: 2, beat: 1 / 4 });
  const xml = toMusicXml(chorale);
  assert.deepEqual(read(xml), ['D5/4', 'C5/2 B4/4 A4/4']);
  assert.match(xml, /<measure number="0" implicit="yes">/);
  assert.deepEqual(played(readMidi(toMidi(chorale))[1])[0], ['on', 74, 3 * 480]);
});

test('the MIDI file has a track for each voice, and a held note sounds once', () => {
  const file = toMidi(piece(['r/2 A4/2 ~A4/2 A4/2', 'D4/1 F4/1'], { end: 2 })), [first, line, cantus] = readMidi(file);
  assert.deepEqual([...file.slice(8, 14)], [0, 1, 0, 3, 1, 224]);
  assert.deepEqual(played(line), [['on', 69, 960], ['off', 69, 2880], ['on', 69, 2880], ['off', 69, 3840]]);
  assert.deepEqual(played(cantus), [['on', 62, 0], ['off', 62, 1920], ['on', 65, 1920], ['off', 65, 3840]]);
  const tempo = first.find((e) => e[1] === 81)[3];
  assert.equal(tempo[0] * 65536 + tempo[1] * 256 + tempo[2], 375000, '80 half notes are 160 quarters');
  assert.deepEqual(first.find((e) => e[1] === 88)[3].slice(0, 2), [4, 2]);
});
