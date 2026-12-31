// The examples say where their notes come from ("from" in content/en/lessons.json). A line with bars is compared here with the
// old exercises in content/exercises. A line without bars is a figure from the text of a book, which isn't there. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { namesOf, tracksOf } from '../js/trio.js';
import { slotsOf } from '../js/shorter.js';
import { slotsFrom } from '../js/rhythm.js';

const folder = new URL('../content/', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, folder)));
const { pages } = read('en/lessons.json');

const PART = 8; // eighth notes in a bar
const LENGTHS = { w: 8, h: 4, q: 2, e: 1 };

// Every voice as a list of { at, length, name }, counted in eighth notes.
function written(score) {
  let at = 0;
  return score.split(/ \| | /).map((piece) => {
    const [name, length] = piece.split(':'), size = LENGTHS[length[0]] * (length[1] === '.' ? 1.5 : 1);
    at += size;
    return { at: at - size, length: size, name: name === 'r' ? null : name };
  });
}
const placed = (slots, line) => line.map((name, i) => ({ at: (slots[i].bar + slots[i].at) * PART, length: slots[i].length * PART, name }));
const whole = (line) => line.map((name, bar) => ({ at: bar * PART, length: PART, name }));

function voicesOf({ voices, notes, answer, cantus, below, position, rhythm, start, enters, slots, species, trio, moving, divided }) {
  if (voices) {
    if (typeof voices.lower === 'string') return [written(voices.upper), written(voices.lower)];
    const names = namesOf(voices);
    const { tracks } = tracksOf({ voices, trio, moving, rhythm, start, divided });
    return names.map((name, i) => placed(tracks[i], voices[name]));
  }
  const line = notes ?? answer;
  if (!cantus) return [whole(line)];
  const parts = slots === 4 || species === 3 ? 4 : 2, full = parts * (cantus.length - 1) + 1;
  const places = rhythm ? slotsFrom(rhythm, start ?? enters) : slots || species > 1 ? slotsOf(cantus.length, line.length < full, parts) : null;
  const own = places ? placed(places, line) : whole(line);
  return below || position === 'below' ? [whole(cantus), own] : [own, whole(cantus)];
}

// Which page a melody is on. The other exercises say it themselves.
const FUX = { 'fux-d': 47, 'fux-e': 51, 'fux-f': 52, 'fux-g': 53, 'fux-a': 55, 'fux-c': 62 };
const BELLERMANN = { d2: 120, e3: 120, e4: 120, f3: 121, f4: 121, g2: 122, e2: 121, c1: 122 };
const pageOf = ({ id, page }) => page ?? FUX[id] ?? BELLERMANN[id.replace('bellermann-', '')];

const pieces = readdirSync(new URL('exercises/', folder)).filter((file) => !/drills|bach|figured|bass|middle|intervals|themes|melody\.json/.test(file))
  .flatMap((file) => read('exercises/' + file).map((e) => ({ ...e, by: e.answerBy ?? e.by ?? (/fux/.test(file) || e.of?.startsWith('fux') ? 'Fux' : 'Bellermann') })))
  .filter((e) => pageOf(e) && (e.voices || e.answer || e.notes));

// How many notes of the example are different in the source. The last note of a voice may be longer than there.
const nameAt = (voice, at) => voice.find((n) => n.at <= at && at < n.at + n.length)?.name ?? null;
function changes(example, source, shift) {
  const end = Math.max(...example.flat().map((n) => n.at));
  return example.flatMap((voice, i) => voice.filter((n) => {
    const cells = n === voice.at(-1) && n.at >= end - end % PART ? 1 : n.length;
    return Array.from({ length: cells }, (_, k) => n.at + k).some((at) => nameAt(source[i], at + shift) !== n.name);
  })).length;
}

const NUMBERS = { One: 1, Two: 2, Three: 3 };
const examples = Object.entries(pages).flatMap(([page, { rules = [], ideas = [] }]) => [...rules, ...ideas].flatMap((rule) => rule.examples.map((example, i) => ({ place: `${page}/${rule.id}/${i + 1}`, ...example }))));

test('the notes of an example are in the bars that it names, with as many changes as it says', () => {
  let compared = 0;
  for (const { place, from, ...example } of examples) {
    const [, after, by, page, first, last, changed] = from?.match(/^(After )?(\w+), .*p\. (\d+), bars (\d+)–(\d+)(?:\. (.*))?$/) ?? [];
    if (!first || place.startsWith('fugue2-beethoven')) continue; // Beethoven's fugues aren't among the exercises
    const voices = voicesOf(example), shift = (first - 1) * PART;
    assert.equal(1 + Math.floor(Math.max(...voices.flat().map((n) => n.at)) / PART), last - first + 1, `${place}: the number of bars`);
    const found = pieces.filter((e) => e.by.includes(by) && pageOf(e) === Number(page)).map(voicesOf)
      .flatMap((source) => (voices.length === 1 ? source.map((voice) => [voice]) : source.length === voices.length ? [source] : [])).map((source) => changes(voices, source, shift));
    const count = NUMBERS[changed?.match(/^(\w+) notes? changed\.$/)?.[1]];
    assert.equal(Boolean(after), Boolean(changed), place);
    const best = Math.min(...found);
    if (count || !after) assert.ok(found.includes(count ?? 0), `${place}: ${from} (${best} changed)`);
    else assert.ok(best <= 3, `${place}: ${from} (${best} changed)`);
    compared++;
  }
  assert.ok(compared > 250);
});

test('a source has the same form everywhere', () => {
  for (const { place, from } of examples) if (from !== undefined) assert.match(from, /(\((1725|1901|1873|1890|1891|1790)\)|Cherubini, A Treatise on Counterpoint and Fugue), pp?\. \d/, place);
});

test('the rules have other music than the ideas they follow from', () => {
  const music = ({ notes, cantus, voices }) => JSON.stringify([notes, cantus, voices]);
  for (const [page, { ideas }] of Object.entries(pages)) {
    if (!ideas) continue;
    const heard = ideas.flatMap((idea) => idea.examples.map(music));
    for (const example of examples) {
      if (example.place.startsWith(page.replace('ideas', '')) && !example.place.startsWith(page)) assert.ok(!heard.includes(music(example)), example.place);
    }
  }
});
