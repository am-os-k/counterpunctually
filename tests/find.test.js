// "Find the dissonances": is what the page asks for, and says about it, true of the music?

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (path) => new URL('../' + path, import.meta.url);
globalThis.fetch = async (path) => new Response(readFileSync(file(path)));
const { lessons, byId, stepOf, inOrder, sourceOfAnswer } = await import('../js/content.js');
const { dissonancesIn } = await import('../js/find.js');
const { readPiece, placesAt, beginsAt } = await import('../js/pieces.js');
const { interval, note } = await import('../js/music.js');
const { bestClef } = await import('../js/melody.js');

const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
const pages = Object.entries(lessons.pages).filter(([, page]) => page.find).map(([id, page]) => ({ id, ...page }));
const lines = pages.flatMap((page) => page.find.map((line) => ({ ...line, page, e: byId(line.exercise), music: dissonancesIn(byId(line.exercise)) })));

test('second, third and fourth species each have a page with one line and a longer one for further practice', () => {
  assert.deepEqual(pages.map(({ id }) => id), [2, 3, 4].flatMap((n) => [`species${n}-dissonances`, `species${n}-more-dissonances`]));
  for (const { id, find } of pages) assert.equal(find.length, id.includes('more') ? 5 : 1);
  assert.equal(new Set(lines.map((l) => l.exercise)).size, lines.length, 'no line twice');
});

test('no line gives away what you write in practice or in the test', () => {
  const path = new Set(inOrder.filter((e) => ['practice', 'test'].includes(stepOf(e).id)));
  for (const { e } of lines) assert.ok(!path.has(e), e.id);
});

test('the line is written out as it stands in the exercise', () => {
  for (const { e, music } of lines) {
    const piece = readPiece(music.voices), notes = piece.voices[e.position === 'above' ? 0 : 1];
    assert.deepEqual(notes.filter(Boolean).map((n) => n.name), e.answer, e.id);
    assert.ok(sourceOfAnswer(e).match(/\d/), e.id);
  }
});

test('every dissonance counts and nothing else, and the page names the right number and voice', () => {
  for (const { e, ask, music } of lines) {
    const piece = readPiece(music.voices), own = e.position === 'above' ? 0 : 1, found = [];
    for (const { bar, at } of piece.tracks[own]) {
      const [upper, lower] = placesAt(piece, { bar, at }).map((i) => piece.answer[i]);
      if (upper && lower && interval(lower, upper).kind === 'dissonant') found.push(String(1 + bar + at));
    }
    assert.deepEqual(music.all, found, e.id);
    assert.ok(ask.endsWith(`There are ${NUMBERS[found.length]}.`), `${e.id}: ${found.length}`);
    if (e.species < 4) assert.ok(ask.includes(own ? 'lower voice' : 'upper voice'), e.id);
  }
});

test('each dissonance does what the page says: it passes, belongs to a cambiata, or is held and steps down', () => {
  for (const { e, why, music } of lines) {
    const piece = readPiece(music.voices), own = e.position === 'above' ? 0 : 1, line = piece.voices[own], slots = piece.tracks[own];
    let cambiatas = 0;
    for (const place of music.all) {
      const bar = Math.floor(place) - 1, at = place % 1, i = slots.findIndex((s) => s.bar === bar && s.at === at);
      const [into, out] = [line[i].step - line[i - 1].step, line[i + 1].step - line[i].step];
      if (e.species === 4) assert.ok(at === 0 && into === 0 && out === -1 && !beginsAt(piece, { bar, at }, e.position === 'above' ? 'upper' : 'lower'), `${e.id} ${place}`);
      else {
        assert.ok(at > 0 && Math.abs(into) === 1, `${e.id} ${place}`);
        if (out === into) continue;
        assert.deepEqual([into, out, line[i + 2].step - line[i + 1].step, line[i + 3].step - line[i + 2].step], [-1, -2, 1, 1], `${e.id} ${place}`);
        cambiatas++;
      }
    }
    assert.equal(cambiatas > 0, why.includes('cambiata'), e.id);
  }
});

// The bars and intervals that the explanations name.
test('the intervals in the explanations are there', () => {
  const said = {
    'fux2-f-above': 'm2 M2 d5 m7', 'fux2-g-below': 'A4 P4 P4 P4 P4', 'fux2-c-above': 'M2 P4 A4', 'fux2-e-above': 'M7 M9 m7', 'second-by-bellermann-d-below': 'M7 P4 m2 m7',
    'second-by-albrechtsberger-c-below': 'P4 A4 d5 P4 m7', 'fux4-e-above': 'm7 P4 M7', 'fux4-d-below': 'M2 M2 m2 M2 m2 M2', 'fux4-f-below': 'M2 P4 M2 P4 M2',
    'fourth-by-bellermann-d-above-1': 'P4 P4 M2 P4 P4 m7', 'fourth-by-bellermann-c-below': 'M2 P4 m2 M2 M2 M2', 'fourth-by-beethoven-d-above': 'm7 M7 m7 P4 m7',
  };
  for (const { e, music } of lines.filter((l) => said[l.exercise])) {
    const piece = readPiece(music.voices);
    assert.equal(music.all.map((place) => {
      const [upper, lower] = placesAt(piece, { bar: Math.floor(place) - 1, at: place % 1 }).map((i) => piece.answer[i]);
      const { quality, number } = interval(lower, upper);
      return quality + number;
    }).join(' '), said[e.id], e.id);
  }
});

test('both voices stand in a clef that suits them', () => {
  for (const { e } of lines) for (const names of [e.answer, e.cantus]) {
    const notes = names.map(note), lowest = Math.min(...notes.map((n) => n.midi));
    if (lowest >= note('G3').midi) assert.equal(bestClef(notes), 'treble', e.id);
    if (lowest <= note('D3').midi) assert.equal(bestClef(notes), 'bass', e.id);
  }
});
