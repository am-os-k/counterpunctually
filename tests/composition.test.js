// "Compose": what is stored, and what is measured. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode, resize, barsShown, lowestRows, pairRow, against, asWritten } from '../js/composition.js';
import { readPiece } from '../js/pieces.js';

const voices = (...lines) => lines.map((line) => ({ clef: 'treble', grid: resize(decode(line), 4) }));
const labels = (row) => row.labels.map((l) => l.label);

test('a voice comes back from storage as it was', () => {
  const line = 'C5/4 D5/2 -/2 C5/2 C5/2a r/4 C5/8 C5/8h';
  assert.equal(encode(decode(line)), line);
  for (const bad of ['H4/2', 'C4/9', 'C4/6 D4/4', 5]) assert.equal(decode(bad), null, String(bad));
});

test('there are always empty bars after the last note', () => {
  assert.equal(barsShown(voices('')), 4);
  assert.equal(barsShown([{ grid: decode('C4/8 '.repeat(6).trim()) }]), 8);
});

test('all voices count from the lowest note, with a number only for something new', () => {
  const three = voices('G5/4 A5/4', 'E5/8', 'C4/8');
  assert.deepEqual(lowestRows(three).map(labels), [['P12', 'M13'], ['M10']]);
  // The middle voice goes under the bottom one: then they count from it.
  const crossed = voices('G4/8', 'C4/8', 'E4/8');
  assert.deepEqual(lowestRows(crossed).map(labels), [['P5'], ['M3']]);
});

test('two voices by themselves, with their motion', () => {
  const row = pairRow(voices('C5/2 D5/2 E5/2 E5/2a', 'C3/8', 'C4/2 B3/2 C4/2 C4/2a'), [2, 0]);
  assert.deepEqual(labels(row), ['P8', 'm10', 'M10', 'M10']);
  assert.deepEqual(row.motions.map((m) => m.kind), ['contrary', 'parallel', 'stay']);
});

test('one note against every other voice', () => {
  const [other, silent] = against(voices('C5/4 D5/4', 'C4/8', 'r/8'), 0, 4);
  assert.deepEqual([other.interval.label, other.lowest, other.motion], ['M9', true, 'oblique']);
  assert.equal(silent.note, undefined);
});

test('a composition can be shown and played like other music', () => {
  const piece = readPiece(asWritten(voices('C5/6 D5/2 D5/8', 'r/4 C4/4')));
  assert.deepEqual(piece.measures, [0, 1, 2]);
  assert.equal(piece.voices[1].filter(Boolean).length, 1);
});
