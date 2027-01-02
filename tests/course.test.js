// The path through the course, and every example on its pages. Run with: node --test

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { makeMelody, check as checkMelody } from '../js/melody.js';
import { makeExercise, check as checkSpecies } from '../js/species1.js';
import { makeExercise as makeSecond, check as checkSecond } from '../js/shorter.js';
import { makeExercise as makeFlorid, check as checkFlorid } from '../js/florid.js';
import { VOICES, FOUR, makeExercise as makeTrio, check as checkTrio } from '../js/trio.js';
import { check as checkTrio2 } from '../js/trio2.js';
import { check as checkTrio3 } from '../js/trio3.js';
import { slotsFrom } from '../js/rhythm.js';
import { check as checkTrio4 } from '../js/trio4.js';
import { check as checkTrio5 } from '../js/trio5.js';
import { check as checkQuartet } from '../js/quartet.js';
import { check as checkQuartet2 } from '../js/quartet2.js';
import * as imitation from '../js/imitation.js';
import * as harmony from '../js/harmony.js';
import { interval, note } from '../js/music.js';
import { readPiece, placesIn } from '../js/pieces.js';

const url = (path) => new URL('../' + path, import.meta.url);
const read = (path) => JSON.parse(readFileSync(url(path)));
const course = read('content/course.json');
const { subjects, steps: stepNames, pages, marks } = read('content/en/lessons.json');
const species = read('content/en/species1.json');
Object.assign(species.marks, read('content/en/species2.json').marks, read('content/en/species3.json').marks, read('content/en/species4.json').marks, read('content/en/species5.json').marks, read('content/en/trio.json').marks, read('content/en/trio2.json').marks, read('content/en/trio3.json').marks, read('content/en/trio4.json').marks, read('content/en/trio5.json').marks, read('content/en/quartet.json').marks, read('content/en/imitation.json').marks, read('content/en/fugue2.json').marks, read('content/en/fugue3.json').marks, read('content/en/swap.json').marks, read('content/en/canon.json').marks, read('content/en/harmony.json').marks);
globalThis.fetch = async (path) => new Response(readFileSync(url(path))); // reads the course the way a page does
const { inOrder, exercises, linesAgainst, path, pathOf, stepOf } = await import('../js/content.js');

const stepsOf = course.flatMap((subject) => (subject.steps ?? []).map((step) => ({ ...step, subject: subject.id })));
const itemsOf = (step) => [...(step.items ?? [step.page]), ...Object.values(step.groups ?? {}).flat()];

test('every exercise and every page has exactly one place on the path', () => {
  const placed = inOrder.map((e) => e.id);
  assert.equal(new Set(placed).size, placed.length, 'nothing twice');
  assert.deepEqual([...placed].sort(), [...Object.keys(pages), ...exercises.map((e) => e.id)].sort());
});

test('an exercise says how it opens with a mode that exists', () => {
  for (const e of inOrder) assert.ok([undefined, 'guided', 'practice'].includes(e.opens) && typeof e.start !== 'string', e.id);
});

test('every subject goes through the same six steps, the species with questions in between the some with real music, or only has the ideas so far, and everything has a name', () => {
  for (const subject of course) {
    const text = subjects[subject.id];
    assert.ok(text.title && text.about);
    if (!subject.steps) continue;
    const ids = subject.steps.map((s) => s.id);
    if (ids.length > 1) {
      assert.deepEqual(ids, Object.keys(stepNames).filter((id) => (id === 'questions' ? subject.id === 'species1' : id === 'find' ? ['species2', 'species3', 'species4'].includes(subject.id) : id === 'real' ? ['cantus', 'species3', 'species5', 'trio3', 'trio4', 'trio5', 'quartet1', 'quartet4', 'quartet5', 'imitation', 'fugue2', 'fugue3', 'fugue4', 'swap', 'canon'].includes(subject.id) : id === 'ear' ? /^(species[2-5]|trio\d|quartet\d)$/.test(subject.id) : true)));
      assert.ok(text.done);
    } else assert.deepEqual(ids, ['ideas']);
    for (const step of subject.steps) {
      assert.ok(text.steps[step.id]);
      for (const group in step.groups) assert.ok(pages[step.page].groups[group]);
    }
  }
});

test('examples only show, they never ask', () => {
  const quizzes = new Set(exercises.filter((e) => e.quiz).map((e) => e.id));
  for (const step of stepsOf.filter((s) => s.id === 'examples')) for (const id of step.items) assert.ok(!quizzes.has(id), id);
  for (const step of stepsOf.filter((s) => ['questions', 'ear'].includes(s.id))) for (const id of step.items) assert.ok(quizzes.has(id), id);
});

test('the ideas have a text, and each question has a right answer and a reason', () => {
  for (const page of Object.values(pages)) {
    if (page.html) {
      const file = url(`content/en/${page.html}.html`);
      assert.ok(existsSync(file));
      for (const [, place] of readFileSync(file, 'utf8').matchAll(/data-example="([^"]*)"/g)) {
        const [id, number] = place.split('/');
        assert.ok(page.ideas?.find((idea) => idea.id === id)?.examples[number - 1], `${page.html}: no example ${place}`);
      }
      for (const [, id] of readFileSync(file, 'utf8').matchAll(/data-page="([^"]*)"/g)) assert.ok(pages[id], `${page.html}: no page ${id}`);
    }
    for (const q of page.questions ?? []) assert.ok(q.answers[q.right] && q.why && new Set(q.answers).size === q.answers.length);
  }
});

// What the checker says about a few bars taken by themselves. The rules for beginning and ending
// only count when the example is about them.
// Remarks that belong to the mistake itself, or that a historical example brings along. Any other remark in a bad example
// is a second fault, and you would hear it without being told.
const COMES_ALONG = {
  leaps: ['leapNotTurned', 'wideRange'], beats: ['perfectRow'], closein: ['farApart'], 'trio2-close': ['trioTwice'], 'trio3-close': ['leadingNoteUp', 'trio3Back', 'trioTwice'],
  'trio-pairs': ['trioAllSame'], 'trio-leaps': ['trioAllSame', 'trioHiddenBass'], 'trio-unison': ['trioAllSame'], 'trio4-with9': ['trioBare'], 'trio4-low': ['trio4Double'],
  'trio4-prepare': ['trioApart'], 'trio5-oblique': ['trioAllSame'], 'trio5-full': ['trioHiddenBass'], 'quartet-double': ['earlyLeadingNote'], 'quartet-end': ['quartetApart', 'quartetCrossing'],
  'fg3-after': ['eighthsLeap', 'imTurn'], 'fg3-full': ['imHidden', 'imTurn'], 'fg3-lead': ['imBeats', 'imSharp', 'imTurn', 'imHidden'], 'fg3-end': ['imHidden', 'imSharp', 'imTurn'], 'fg4-pairs': ['eighthsLeap', 'fgBare'], 'fg4-theme': ['eighthsLeap', 'imHidden'], 'fg4-end': ['leapNotTurned', 'imHidden'],
  'swap-leap': ['swapOctave'], 'swap-fifth-beat': ['eighthsLeap', 'flatDown'], // as Fux wrote them
  'cn-steps': ['imApart'], // Prout's voices are further apart
  'fb2-nine': ['hBigLeap'], // Bach's bass goes down an octave
  free: ['earlyLeadingNote'], // Beethoven's four bars, where the checker remarks on his C sharp too
};
const WHOLE = ['twoPeaks', 'manyLeaps', 'wholeInside', 'imIdle']; // these say nothing about a few bars
const ENDS = ['melodyStart', 'melodyEnd', 'melodyClose', 'melodyCloseLeap', 'startAbove', 'startBelow', 'ending', 'closeAbove', 'closeBelow', 'noLeaps', 'unisonInside', 'foreignNoteNoSharp',
  'trioStart', 'trioEnd', 'trioMinorEnd', 'trioRaisedEnd', 'trioClose', 'quartetStart', 'quartetEnd', 'quartetMinorEnd', 'quartetClose', 'quartetUnison', 'quartetNoThird', 'quartetThin', 'imEnd', 'imClose'];
const isImitation = (example) => !example.figures && typeof Object.values(example.voices ?? {})[0] === 'string';
function findings(example, rule) {
  const { notes, cantus, below, slots, rhythm, start, voices, trio, moving, divided, final, leads, part, signature } = example;
  let result;
  if (example.figures) {
    const ex = harmony.makeExercise({ ...example, write: FOUR, whole: true });
    result = harmony.check(ex, ex.answer);
  } else if (isImitation(example)) {
    const ex = imitation.makeExercise({ voices, leads, part, signature, whole: true, ...(example.canon && { canon: { loose: true, ...example.canon } }), ...(example.fugue && { fugue: example.fugue }), ...(final && { final }) });
    result = imitation.check(ex, ex.answer);
  } else if (voices?.fourth) {
    const firmus = FOUR.find((name) => name !== moving && !divided?.[name]);
    const ex = makeTrio({ voices, trio, moving, rhythm, start, divided, firmus, write: FOUR, final: final ?? 'D', part: true });
    ex.home = note(ex.final + '4');
    result = [checkQuartet, checkQuartet2, checkTrio3, checkTrio4, checkTrio5][(trio ?? 1) - 1](ex, ex.answer);
  } else if (voices) {
    const ex = makeTrio({ voices, trio, moving, rhythm, start, firmus: moving !== 'lower' ? 'lower' : trio === 4 ? 'upper' : 'middle', write: VOICES, final: final ?? (/close-e$|^trio2-rest|^trio5-start/.test(rule.id) ? 'E' : 'D'), part: true });
    if (rule.id === 'trio-begin') ex.home = ex.cantus[0];
    if (trio === 5) ex.home = note(ex.final + '4'); // these bars come from the middle of a piece
    result = [checkTrio, checkTrio2, checkTrio3, checkTrio4, checkTrio5][(trio ?? 1) - 1](ex, ex.answer);
  } else if (rhythm) {
    const ex = makeFlorid({ cantus, answer: notes, rhythm, start, position: below ? 'below' : 'above', final: final ?? 'D', swap: example.swap, part: rule.id !== 'swap-ends' });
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
  for (const rule of [...(page.rules ?? []), ...(page.ideas ?? [])]) {
    test(`${name}, "${rule.rule ?? rule.id}": the bad examples break this rule and the good ones don't`, () => {
      for (const id of rule.marks) assert.ok(marks[id] ?? species.marks[id], id + ' has a text');
      for (const example of rule.examples) {
        if (example.good === undefined) continue; // only to listen to
        if (rule.id === 'quartet5-all') continue; // three voices with shorter notes, and the checker knows only one
        const { mistakes, weak } = findings(example, rule);
        const notes = isImitation(example) ? Object.values(example.voices)[0].split(' | ') : example.figures ? example.voices.first.split(' | ') : example.notes ?? example.voices[example.moving === 'lower' ? 'middle' : 'lower'] ?? example.voices[FOUR.find((name) => name !== example.moving && !example.divided?.[name])];
        const shown = `${notes.join(' ')}: ${[...mistakes, ...weak]}`;
        for (const bar of example.bars ?? []) assert.ok(bar - (example.firstBar ?? 1) < notes.length);
        if (isImitation(example)) for (const voice of Object.values(example.voices)) assert.equal(voice.split(' | ').length, notes.length);
        else if (example.figures) for (const voice of FOUR) assert.equal(example.voices[voice].split(' | ').length, notes.length);
        else if (example.voices && example.rhythm) {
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
          if (!['trio2-third', 'trio3-back', 'trio3-cambiata', 'quartet2-third', 'quartet2-need', 'quartet3-need', 'quartet3-run', 'fb-fifth'].includes(rule.id)) assert.deepEqual(hits, [], shown); // Fux or Bach allows it, but it is worth a look
        } else {
          if (rule.marks.length && !rule.ear) assert.ok(hits.length, 'found: ' + shown);
          assert.ok(example.bars?.length || example.swapBars?.length, 'a bad example shows where it goes wrong');
          if (!rule.id.match(/hidden/) && !(rule.id === 'beats' && !example.slots)) assert.deepEqual(mistakes.filter((id) => !rule.marks.includes(id)), [], 'and nothing else is wrong: ' + shown);
          if (!rule.ear) assert.deepEqual(weak.filter((id) => ![...rule.marks, ...WHOLE, ...(COMES_ALONG[rule.id] ?? [])].includes(id)), [], 'and nothing else is worth a remark: ' + shown);
        }
      }
    });
  }
}

// These are no rules. They tell what follows from the others.
const NO_RULE = ['deadEnd', 'freeStuck', 'freeClose', 'notSure5'];
test('every mark the checker can give leads to a page that explains it', () => {
  const explained = new Set(Object.values(pages).flatMap((page) => (page.rules ?? []).flatMap((rule) => rule.marks)));
  const missing = [...Object.keys(marks), ...Object.keys(species.marks)].filter((id) => !explained.has(id) && ![...NO_RULE, 'octaveDownMelody', 'foreignNoteInKey'].includes(id) && !id.endsWith('Many'));
  assert.deepEqual(missing, []);
});

test('every mark says whose rule it is, or that no author states it', () => {
  const { kinds, marks: sources } = read('content/en/rule-sources.json');
  const files = ['lessons', 'species1', 'species2', 'species3', 'species4', 'species5', 'trio', 'trio2', 'trio3', 'trio4', 'trio5', 'quartet', 'imitation', 'fugue2', 'fugue3', 'swap', 'canon', 'harmony'];
  const all = files.flatMap((name) => Object.keys(read(`content/en/${name}.json`).marks)).filter((id) => !NO_RULE.includes(id) && !id.endsWith('Many'));
  assert.deepEqual(Object.keys(sources).sort(), all.sort());
  for (const [id, source] of Object.entries(sources)) assert.ok(kinds[source] || /p{1,2}\. \d/.test(source), id);
});

test('the full translations are complete, with all their pictures', () => {
  for (const [name, pictures] of [['bellermann-melody', 49], ['fux-first-species', 20], ['fux-second-species', 23], ['fux-third-species', 20], ['fux-fourth-species', 21], ['fux-fifth-species', 8], ['fux-three-voices-first-species', 30], ['fux-three-voices-second-species', 10], ['fux-three-voices-third-species', 5], ['fux-three-voices-fourth-species', 19], ['fux-three-voices-fifth-species', 8], ['fux-four-voices-first-species', 13], ['fux-four-voices-second-species', 4], ['fux-four-voices-third-species', 18], ['fux-four-voices-fourth-species', 11], ['fux-four-voices-fifth-species', 6]]) {
    const html = readFileSync(url(`content/en/sources/${name}.html`), 'utf8');
    const files = [...html.matchAll(/src="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(files.length, pictures);
    for (const file of files) assert.ok(existsSync(url(file)), file);
  }
});

// What our rules say about melodies that the old teachers used all the same.
const OWN = {
  'bellermann-d7': 'melodyCloseLeap,melodyEnd', 'beethoven-f': 'majorSixthLeap', 'beethoven-c': 'majorSixthLeap',
  'albrechtsberger-c': 'sixthDown', 'cherubini-c3': 'sharpInMelody,sharpInMelody,sharpInMelody',
};
test('the melodies to study follow the rules, except where their teachers go their own way, and each has its words', () => {
  const collection = read('content/exercises/melodies.json');
  const items = pages['cantus-study'].studies.flatMap((s) => s.items);
  assert.deepEqual(items.map((i) => i.melody).sort(), collection.map((m) => m.id).sort());
  const own = {};
  for (const { melody, name, say } of items) {
    const { notes, signature, by } = collection.find((m) => m.id === melody);
    const ex = makeMelody({ notes, signature });
    const { mistakes } = checkMelody(ex, ex.answer);
    if (mistakes.length) own[melody] = mistakes.map((m) => m.id).join();
    assert.ok(name.replace(/^(.*, e|E)nding on /, '').startsWith(notes.at(-1).slice(0, -1).replace('b', '♭')), melody);
    assert.ok(say && by);
  }
  assert.deepEqual(own, OWN);
});

test('each page with faulty lines leads to its exercises, and the text says that the mistakes are fictive', () => {
  for (const step of stepsOf.filter((s) => s.groups?.albrechtsberger)) {
    const [page, ...lines] = step.groups.albrechtsberger;
    assert.deepEqual(pages[page].faulty, lines);
    assert.match(pages[page].intro, /fictive mistakes/);
  }
});

test('the rules know the notes of keys with sharps and flats', () => {
  // In D major the C natural is outside the key, and in C minor the raised note is a B natural.
  const wrong = (id, bar, name) => {
    const ex = makeExercise(exercises.find((e) => e.id === id));
    return checkSpecies(ex, ex.cantus.map((n, i) => (i === bar ? note(name) : null))).mistakes.map((m) => m.id);
  };
  assert.ok(wrong('salzer-d-above', 4, 'C5').includes('foreignNoteNoSharp'));
  assert.ok(wrong('salzer-cm-above', 9, 'Bb4').includes('closeAbove'));
});

test('every subject with steps has an address, and no address is used twice', async () => {
  const addresses = course.filter((subject) => subject.steps).map((subject) => subject.address);
  for (const address of addresses) assert.match(address ?? '', /^[a-z]+(-[a-z]+)*$/);
  assert.equal(new Set(addresses).size, addresses.length);
  assert.ok(!addresses.includes('sources') && !addresses.some((address) => existsSync(url(address))), 'this folder is already used');
  const all = inOrder.map((e) => e.address);
  assert.equal(new Set(all).size, all.length);
  for (const address of all) assert.match(address, /^[a-z-]+\/[a-z0-9-]+$/);
  assert.equal(inOrder.find((e) => e.id === 'cantus-ideas').address, 'cantus-firmus/ideas');
});

test('a side branch has a path of its own, and the main path goes on without it', () => {
  const { branches } = read('content/en/lessons.json');
  const last = course.findLastIndex((subject) => !subject.branch);
  assert.ok(course.every((subject, i) => (i > last ? branches[subject.branch]?.title : !subject.branch)), 'side branches come after the main path');
  assert.ok(path.length && path.every((e) => !stepOf(e).subject.branch));
  for (const id of Object.keys(branches)) assert.ok(pathOf(id).length && pathOf(id).every((e) => stepOf(e).subject.branch === id), id);
  assert.equal(inOrder.find((e) => e.id === 'figured-ideas').address, 'figured-bass/ideas');
});

test('every question about a chant can be answered with a note that the chant has', () => {
  for (const page of Object.values(pages).filter((p) => p.chants)) for (const chant of page.chants) {
    const notes = chant.phrases.flat().flatMap(([, names]) => names.split(' '));
    for (const { ask, any, all, why } of chant.questions) {
      assert.ok(why && (any ?? all).length, ask);
      for (const place of any ?? all) assert.ok(notes[place], `${chant.title}: ${ask}`);
    }
  }
});

test('the pieces for two voices keep the rules of the course, and each question has its answer in the bars that are shown', () => {
  for (const page of Object.values(pages).filter((p) => p.duets)) for (const { title, voices, leads, passages } of page.duets) {
    const ex = imitation.makeExercise({ voices, leads, whole: true });
    assert.deepEqual(imitation.check(ex, ex.answer).mistakes, [], title);
    const begins = ex.slots.map((s) => String(s.bar + 1 + s.at));
    for (const { bars: [from, to], questions } of passages) for (const { ask, any, all, why } of questions) {
      assert.ok(why && (any ?? all).length, ask);
      for (const place of any ?? all) assert.ok(begins.includes(place) && place >= from && place < to + 1, `${title}: ${ask}`);
    }
  }
});
test('the questions about dissonances in the pieces by Lassus have all the right answers, and no others', () => {
  const [oculus, beatus] = pages['species5-real'].duets;
  const clashes = ({ voices }, [from, to], wanted) => {
    const [upper, lower] = [voices.upper, voices.lower].map(imitation.read);
    const at = (notes, cell) => notes.find((r) => r.start <= cell && cell < r.end)?.n;
    return [...new Set([...upper, ...lower].map((r) => r.start))].sort((a, b) => a - b)
      .filter((cell) => cell >= (from - 1) * 8 && cell < to * 8 && wanted(cell) && at(upper, cell) && at(lower, cell) && interval(at(lower, cell), at(upper, cell)).kind === 'dissonant')
      .map((cell) => String(1 + cell / 8));
  };
  const [, passing, held, close] = oculus.passages, first = (cell) => cell % 8 === 0;
  assert.deepEqual(clashes(oculus, passing.bars, () => true), passing.questions[0].all);
  assert.deepEqual(clashes(oculus, held.bars, first), held.questions[0].any);
  assert.deepEqual(clashes(oculus, close.bars, first), close.questions[0].any);
  assert.deepEqual(clashes(beatus, beatus.passages[1].bars, first), beatus.passages[1].questions[0].all);
});

const real = Object.values(pages).filter((p) => p.pieces).flatMap((p) => p.pieces);
test('each question about a piece in free voices has its answer in the bars that are shown, and what is coloured is there', () => {
  for (const { title, voices, passages, colour } of real) {
    const piece = readPiece(voices), begins = new Set(piece.slots.filter((s) => !s.rest).map((s) => (s.at < 1 ? String(s.bar + 1 + s.at) : `${s.bar + 1}+${s.at}`)));
    for (const { bars: [from, to], questions } of passages) for (const { ask, any, all, why, colour } of questions) {
      assert.ok(why && (any ?? all).length, ask);
      for (const place of any ?? all) assert.ok(begins.has(place) && parseFloat(place) >= from && parseFloat(place) < to + 1, `${title}: ${ask}`);
      if (colour) assert.ok(placesIn(piece, colour).length, ask);
    }
    if (colour) assert.ok(placesIn(piece, colour).length);
  }
});
test('the theme of the first Invention is coloured wherever it comes, upright or upside down, and nowhere else', () => {
  const { voices, colour } = pages['imitation-real'].pieces[0], piece = readPiece(voices), counts = { 1: 0, '-1': 0 };
  const SHAPE = [1, 1, 1, -2, 1, -2];
  const found = Object.fromEntries(piece.names.map((name, v) => [name, piece.tracks[v].flatMap((slot, i) => {
    const notes = piece.voices[v].slice(i, i + 7), slots = piece.tracks[v].slice(i, i + 7);
    if (notes.length < 7 || !notes.every(Boolean) || !slots.every((s) => s.length === 1 / 16)) return [];
    const way = [1, -1].find((way) => SHAPE.every((step, k) => notes[k + 1].step - notes[k].step === step * way));
    if (!way) return [];
    counts[way]++;
    const begin = slot.bar + 1 + slot.at;
    return [`${begin}-${begin + 0.375}`];
  })]));
  assert.deepEqual(found, colour);
  assert.deepEqual(counts, { 1: 18, '-1': 19 }); // the page says so
});
test('the theme of the C minor fugue is coloured in its eight entries, and each goes the same way but for one note of the answer', () => {
  const { voices, colour } = pages['fugue3-real'].pieces[0], piece = readPiece(voices);
  const entries = piece.names.flatMap((name, v) => colour[name].map((span) => placesIn(piece, { [name]: [span] }).filter((i) => !piece.ties[i]).map((i) => piece.answer[i])));
  const theme = placesIn(piece, { second: ['1.125-3'] }).filter((i) => !piece.ties[i]).map((i) => piece.answer[i]);
  const shape = (notes) => notes.slice(1).map((n, k) => n.step - notes[k].step);
  assert.equal(entries.length, 8);
  for (const entry of entries) {
    assert.equal(entry.length, theme.length);
    const other = shape(entry).flatMap((step, k) => (step === shape(theme)[k] ? [] : [k]));
    assert.ok(!other.length || other.join() === '2,3', other.join()); // the steps into and out of the fourth note
  }
});
test('the themes of the E minor fugue and of Contrapunctus 1 are coloured where they come', () => {
  for (const [id, first, length, count, ways] of [['fugue2-real', { first: ['1-2.6875'] }, 24, 9, 'steps'], ['fugue4-real', { second: ['1-5'] }, 12, 11, 'count']]) {
    const { voices, colour } = pages[id].pieces[0], piece = readPiece(voices);
    const notes = (spans) => placesIn(piece, spans).filter((i) => !piece.ties[i]).map((i) => piece.answer[i]);
    const shape = (list) => list.slice(1).map((n, k) => n.step - list[k].step).join();
    const theme = notes(first), entries = Object.entries(colour).flatMap(([name, list]) => list.map((span) => notes({ [name]: [span] })));
    assert.equal(theme.length, length);
    assert.equal(entries.length, count);
    for (const entry of entries) {
      // The last entry of the E minor fugue breaks off.
      if (ways === 'steps') assert.ok(shape(theme).startsWith(shape(entry)) && [13, length].includes(entry.length), id);
      else assert.equal(entry.length, length, id);
    }
  }
});
test('an example against a cantus firmus has as many notes as its rhythm asks for, also when it is only to listen to', () => {
  for (const [name, page] of Object.entries(pages)) for (const { examples } of [...(page.ideas ?? []), ...(page.rules ?? [])]) for (const { notes, cantus, rhythm, start } of examples) {
    if (!rhythm || !notes || !cantus) continue;
    const slots = slotsFrom(rhythm, start);
    assert.equal(slots.length, notes.length, `${name}: ${notes.join(' ')}`);
    assert.ok(slots.at(-1).bar < cantus.length, `${name}: ${notes.join(' ')}`);
  }
});

test('in a few bars of a piece every note is shown, and so every place that a question asks for can be clicked', () => {
  for (const [id, page] of Object.entries(pages)) for (const work of [...(page.duets ?? []), ...(page.pieces ?? [])]) for (const { bars: [from, to], questions } of work.passages) {
    const voices = Object.fromEntries(Object.entries(work.voices).map(([name, voice]) => [name, voice.split(' | ').slice(from - 1, to).join(' | ')]));
    const ex = page.duets ? imitation.makeExercise({ voices, leads: work.leads, part: true, excerpt: true, whole: true }) : readPiece(voices);
    const slots = ex.slots ?? ex.tracks.flat();
    const shown = new Set(slots.map((s) => (s.at < 1 ? String(from + s.bar + s.at) : `${from + s.bar}+${s.at}`)));
    for (const { ask, any, all } of questions) for (const place of any ?? all) assert.ok(shown.has(place), `${id}, bars ${from} to ${to}: ${ask} ${place}`);
  }
});
