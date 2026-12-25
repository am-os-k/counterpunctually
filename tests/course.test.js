// The path through the course, and every example on its pages. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeMelody, check as checkMelody } from '../js/melody.js';
import { makeExercise, check as checkSpecies } from '../js/species1.js';
import { makeExercise as makeSecond, check as checkSecond, slotsOf } from '../js/shorter.js';
import { makeExercise as makeFlorid, check as checkFlorid } from '../js/florid.js';
import { VOICES, makeExercise as makeTrio, check as checkTrio } from '../js/trio.js';
import { check as checkTrio2 } from '../js/trio2.js';
import { check as checkTrio3 } from '../js/trio3.js';
import { slotsFrom } from '../js/rhythm.js';
import { check as checkTrio4 } from '../js/trio4.js';
import { check as checkTrio5 } from '../js/trio5.js';
import { note } from '../js/music.js';

const url = (path) => new URL('../' + path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(url(path)));
const course = read('content/course.json');
const { subjects, steps: stepNames, pages, marks } = read('content/en/lessons.json');
const species = read('content/en/species1.json');
Object.assign(species.marks, read('content/en/species2.json').marks, read('content/en/species3.json').marks, read('content/en/species4.json').marks, read('content/en/species5.json').marks, read('content/en/trio.json').marks, read('content/en/trio2.json').marks, read('content/en/trio3.json').marks, read('content/en/trio4.json').marks, read('content/en/trio5.json').marks);
const exercises = ['masters', 'melody', 'intervals', 'species1-fux', 'species1-drills', 'species1-bellermann', 'species1-melodies', 'species2-fux', 'species2-drills', 'species2-melodies', 'species3-fux', 'species3-drills', 'species3-melodies', 'species4-fux', 'species4-drills', 'species4-melodies', 'species5-fux', 'species5-drills', 'species5-melodies', 'trio-fux', 'trio-masters', 'trio-one', 'trio-drills', 'trio-melodies', 'trio2-fux', 'trio2-one', 'trio2-drills', 'trio2-melodies',
  'trio3-fux', 'trio3-bellermann', 'trio3-one', 'trio3-drills', 'trio3-melodies',
  'trio4-fux', 'trio4-bellermann', 'trio4-one', 'trio4-drills', 'trio4-melodies',
  'trio5-fux', 'trio5-one', 'trio5-drills', 'trio5-melodies']
  .flatMap((name) => read(`content/exercises/${name}.json`).exercises ?? read(`content/exercises/${name}.json`));

const stepsOf = course.flatMap((subject) => (subject.steps ?? []).map((step) => ({ ...step, subject: subject.id })));
const itemsOf = (step) => [...(step.items ?? [step.page]), ...Object.values(step.groups ?? {}).flat()];

test('every exercise and every page has exactly one place on the path', () => {
  const placed = stepsOf.flatMap(itemsOf);
  assert.equal(new Set(placed).size, placed.length, 'nothing twice');
  assert.deepEqual([...placed].sort(), [...Object.keys(pages), ...exercises.map((e) => e.id)].sort());
});

test('every subject goes through the same six steps, or only has the ideas so far, and everything has a name', () => {
  for (const subject of course) {
    const text = subjects[subject.id];
    assert.ok(text.title && text.about);
    if (!subject.steps) continue;
    const ids = subject.steps.map((s) => s.id);
    if (ids.length > 1) {
      assert.deepEqual(ids, Object.keys(stepNames));
      assert.ok(text.done);
    } else assert.deepEqual(ids, ['ideas']);
    for (const step of subject.steps) {
      assert.ok(text.steps[step.id]);
      for (const group in step.groups) assert.ok(pages[step.page].groups[group]);
    }
  }
});

test('the ideas have a text, and each question has a right answer and a reason', () => {
  for (const page of Object.values(pages)) {
    if (page.html) assert.ok(existsSync(url(`content/en/${page.html}.html`)));
    for (const q of page.questions ?? []) assert.ok(q.answers[q.right] && q.why && new Set(q.answers).size === q.answers.length);
  }
});

// What the checker says about a few bars taken by themselves. The rules for beginning and ending
// only count when the example is about them.
const ENDS = ['melodyStart', 'melodyEnd', 'melodyClose', 'startAbove', 'startBelow', 'ending', 'closeAbove', 'closeBelow', 'noLeaps', 'unisonInside', 'foreignNoteNoSharp',
  'trioStart', 'trioEnd', 'trioMinorEnd', 'trioRaisedEnd', 'trioClose'];
function findings({ notes, cantus, below, slots, rhythm, start, voices, trio, moving, final }, rule) {
  let result;
  if (voices) {
    const ex = makeTrio({ voices, trio, moving, rhythm, start, firmus: moving !== 'lower' ? 'lower' : trio === 4 ? 'upper' : 'middle', write: VOICES, final: final ?? (/close-e$|^trio2-rest|^trio5-start/.test(rule.id) ? 'E' : 'D'), part: true });
    if (rule.id === 'trio-begin') ex.home = ex.cantus[0];
    if (trio === 5) ex.home = note(ex.final + '4'); // these bars come from the middle of a piece
    result = [checkTrio, checkTrio2, checkTrio3, checkTrio4, checkTrio5][(trio ?? 1) - 1](ex, ex.answer);
  } else if (rhythm) {
    const ex = makeFlorid({ cantus, answer: notes, rhythm, start, position: below ? 'below' : 'above', final: 'D', part: true });
    assert.equal(ex.slots.length, notes.length, notes.join(' '));
    assert.ok(ex.slots.at(-1).bar < cantus.length);
    result = checkFlorid(ex, ex.answer);
  } else if (slots) {
    const ends = ['close2', 'close-e', 'close-a', 'rest', 'close3', 'close3-a', 'start3', 'close4', 'close4-e'].includes(rule.id);
    const ex = makeSecond({ cantus, answer: notes, position: below ? 'below' : 'above', final: { 'close-e': 'E', rest: 'E', start3: 'E', 'close4-e': 'E', 'close-a': 'A', 'close3-a': 'A' }[rule.id] ?? 'D', species: slots === 'held' ? 4 : slots === 4 ? 3 : 2, rest: slots === 'rest' || slots === 'held', part: !ends });
    assert.equal(ex.slots.length, notes.length, notes.join(' '));
    result = checkSecond(ex, ex.answer);
  } else if (cantus) {
    const final = rule.id === 'end' ? 'E' : 'D';
    const ex = makeExercise({ cantus, answer: notes, position: below ? 'below' : 'above', final });
    result = checkSpecies(ex, ex.answer);
  } else {
    const home = ['ground', 'mode'].includes(rule.id) ? notes[0] : notes.at(-1);
    const ex = { ...makeMelody({ notes, blank: 'all' }), home: note(home) };
    result = checkMelody(ex, ex.answer);
  }
  const ids = (list) => list.map((m) => m.id).filter((id) => rule.marks.includes(id) || !ENDS.includes(id));
  return { mistakes: ids(result.mistakes), weak: ids(result.weak) };
}

for (const [name, page] of Object.entries(pages)) {
  for (const rule of page.rules ?? []) {
    test(`${name}, "${rule.rule}": the bad examples break this rule and the good ones don't`, () => {
      for (const id of rule.marks) assert.ok(marks[id] ?? species.marks[id], id + ' has a text');
      for (const example of rule.examples) {
        const { mistakes, weak } = findings(example, rule);
        const notes = example.notes ?? example.voices[example.moving === 'lower' ? 'middle' : 'lower'];
        const shown = `${notes.join(' ')}: ${[...mistakes, ...weak]}`;
        for (const bar of example.bars ?? []) assert.ok(bar <= notes.length);
        if (example.trio === 5) {
          const places = slotsFrom(example.rhythm, example.start);
          assert.deepEqual([places.length, places.at(-1).bar], [example.voices[example.moving].length, notes.length - 1], shown);
        } else if (example.moving) {
          const count = example.trio === 3 ? 4 : 2;
          assert.ok([count - 1, count].includes(count * notes.length - example.voices[example.moving].length));
        }
        else if (example.voices) assert.equal(new Set(Object.values(example.voices).map((v) => v.length)).size, 1);
        else if (!example.slots && !example.rhythm) assert.equal(example.cantus?.length ?? example.notes.length, example.notes.length);
        const hits = [...mistakes, ...weak].filter((id) => rule.marks.includes(id) || (rule.id === 'hidden' && id === 'parallelPerfect') || (rule.id === 'beats' && id === 'parallelPerfect'));
        if (example.good) {
          assert.deepEqual(mistakes, [], shown);
          if (!['trio2-third', 'trio3-back', 'trio3-cambiata'].includes(rule.id)) assert.deepEqual(hits, [], shown); // Fux allows it, but it is worth a look
        } else {
          if (rule.marks.length && !rule.ear) assert.ok(hits.length, 'found: ' + shown);
          assert.ok(example.bars?.length, 'a bad example shows where it goes wrong');
          if (!rule.id.match(/hidden/) && !(rule.id === 'beats' && !example.slots)) assert.deepEqual(mistakes.filter((id) => !rule.marks.includes(id)), [], 'and nothing else is wrong: ' + shown);
        }
      }
    });
  }
}

test('every mark the checker can give leads to a page that explains it', () => {
  const explained = new Set(Object.values(pages).flatMap((page) => (page.rules ?? []).flatMap((rule) => rule.marks)));
  const missing = [...Object.keys(marks), ...Object.keys(species.marks)].filter((id) => !explained.has(id) && !['deadEnd', 'octaveDownMelody', 'foreignNoteInKey'].includes(id));
  assert.deepEqual(missing, []);
});

test('the full translations are complete, with all their pictures', () => {
  for (const [name, pictures] of [['bellermann-melody', 49], ['fux-first-species', 20], ['fux-second-species', 23], ['fux-third-species', 20], ['fux-fourth-species', 21], ['fux-fifth-species', 8], ['fux-three-voices-first-species', 30], ['fux-three-voices-second-species', 10], ['fux-three-voices-third-species', 5], ['fux-three-voices-fourth-species', 19], ['fux-three-voices-fifth-species', 8]]) {
    const html = readFileSync(url(`content/en/sources/${name}.html`), 'utf8');
    const files = [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(files.length, pictures);
    for (const file of files) assert.ok(existsSync(url(file)), file);
  }
});

test('the melodies to study break no rule, and each has lines to write in every species', () => {
  const collection = read('content/exercises/melodies.json');
  const { studies } = pages['cantus-study'];
  const items = studies.flatMap((s) => s.items);
  assert.deepEqual(items.map((i) => i.melody).sort(), collection.map((m) => m.id).sort());
  for (const { melody, name, say } of items) {
    const { notes, signature, by } = collection.find((m) => m.id === melody);
    const ex = makeMelody({ notes, signature });
    assert.deepEqual(checkMelody(ex, ex.answer).mistakes, [], melody);
    assert.ok(name.replace('Ending on ', '').startsWith(notes.at(-1).slice(0, -1).replace('b', '♭')), melody);
    assert.ok(say && by);
    for (const position of ['above', 'below']) for (const kind of [undefined, 2, 3, 4, 5]) {
      const lines = exercises.filter((e) => e.cantus?.join() === notes.join() && e.position === position && e.answer && e.species === kind);
      assert.ok(lines.length, `${melody} ${position}`);
    }
    const against = (voice, trio) => exercises.filter((e) => e.of === melody && e.firmus === voice && e.write.length === 2 && (e.trio ?? 1) === trio).length;
    for (const voice of VOICES) {
      assert.equal(against(voice, 1), 1, `${melody} ${voice}`);
      for (const trio of [2, 3, 5]) assert.ok(against(voice, trio), `${melody} ${voice}, species ${trio}`);
    }
  }
});

test('the faulty lines by Albrechtsberger have all their mistakes, and red notes that exist', () => {
  const counts = [];
  for (const [id, page] of Object.entries(pages).filter(([id]) => id.endsWith('-albrechtsberger'))) {
    for (const { items: [faulty, better], text } of page.studies) {
      const numbers = ['six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
      assert.equal(numbers[faulty.mistakes.length - 6], text.match(/He counts (\w+) mistakes/)[1], id);
      counts.push(faulty.mistakes.length);
      assert.ok(faulty.bars.every((i) => i >= 1 && i <= faulty.notes.length));
      assert.deepEqual(faulty.cantus, better.cantus);
      for (const { notes, cantus, slots, rhythm, start } of [faulty, better]) {
        const places = rhythm ? slotsFrom(rhythm, start) : slots ? slotsOf(cantus.length, slots === 'rest', slots === 4 ? 4 : 2) : cantus;
        assert.equal(places.length, notes.length, id);
        if (rhythm) assert.deepEqual([places.at(-1).bar, places.at(-1).at], [cantus.length - 1, 0]);
      }
    }
  }
  assert.deepEqual(counts, [6, 7, 8, 12, 11, 13, 9]);
});

test('the answers that were worked out break no rule, also in keys with sharps and flats', () => {
  const made = read('content/exercises/species1-melodies.json');
  assert.equal(made.length, 46);
  for (const data of made) {
    const ex = makeExercise(data);
    assert.deepEqual(checkSpecies(ex, ex.answer).mistakes, [], data.id);
  }
  // In D major the C natural is outside the key, and in C minor the raised note is a B natural.
  const wrong = (id, bar, name) => {
    const ex = makeExercise(made.find((e) => e.id === id));
    return checkSpecies(ex, ex.answer.map((n, i) => (i === bar ? note(name) : n))).mistakes.map((m) => m.id);
  };
  assert.ok(wrong('salzer-d-above', 4, 'C5').includes('foreignNoteNoSharp'));
  assert.ok(wrong('salzer-cm-above', 9, 'Bb4').includes('closeAbove'));
});

test('every subject with steps has an address, and no address is used twice', async () => {
  const addresses = course.filter((subject) => subject.steps).map((subject) => subject.address);
  for (const address of addresses) assert.match(address ?? '', /^[a-z]+(-[a-z]+)*$/);
  assert.equal(new Set(addresses).size, addresses.length);
  assert.ok(!addresses.includes('sources') && !addresses.some((address) => existsSync(url(address))), 'this folder is already used');
  globalThis.fetch = async (path) => new Response(readFileSync(url(path)));
  const { inOrder } = await import('../js/content.js');
  const all = inOrder.map((e) => e.address);
  assert.equal(new Set(all).size, all.length);
  for (const address of all) assert.match(address, /^[a-z-]+\/[a-z0-9-]+$/);
  assert.equal(inOrder.find((e) => e.id === 'cantus-ideas').address, 'cantus-firmus/ideas');
});
