// The real music for three or more free voices: can it be read, does each question have its answer, and does the music
// really keep the rules where the page says so?

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPiece, placesAt, timeOf, answerAt, stillSounds, beginsAt } from '../js/pieces.js';
import { contradicts, interval } from '../js/music.js';
import { leapMark } from '../js/melody.js';
import { motion, perfectAgain, sameWay } from '../js/species1.js';

const { pages } = JSON.parse(readFileSync(new URL('../content/en/lessons.json', import.meta.url)));
const works = Object.entries(pages).flatMap(([id, page]) => (page.pieces ?? []).map((work) => ({ id, ...work })));

// "7.5" is the middle of bar 7, "7+1" the third half note of a bar in triple time.
const momentOf = (place) => {
  const [bar, late] = place.split('+').map(Number);
  return { bar: Math.floor(bar) - 1, at: late ?? bar % 1 };
};

test('each question about a piece has its answer where something begins, in the bars that are shown', () => {
  for (const { id, title, voices, passages } of works) {
    const piece = readPiece(voices);
    for (const { bars: [from, to], questions } of passages) for (const { ask, any, all, why, voices: about } of questions) {
      assert.ok(why && (any ?? all).length, `${id}: ${ask}`);
      for (const place of any ?? all) {
        const { bar, at } = momentOf(place), names = Array.isArray(about) ? about : about?.[place];
        assert.ok(bar + 1 >= from && bar + 1 <= to && piece.slots.some((s) => s.bar === bar && s.at === at), `${title}: ${ask}`);
        assert.ok(!names || names.every((name) => piece.names.includes(name)), `${title}: ${ask}`);
        assert.ok(answerAt(piece, { bar, at }, names).places.length, `${title}: ${ask}`);
      }
    }
  }
});

// ------------------------------------------------------- the rules, for any number of free voices

const WHOLE = 1, HALF = 0.5, QUARTER = 0.25, EIGHTH = 0.125;

// Every voice as whole notes and rests, with everything that is held: { n, start, end }.
function sungIn(piece) {
  return piece.tracks.map((slots, v) => {
    const notes = [];
    slots.forEach((slot, k) => {
      const i = piece.starts[v] + k, start = timeOf(piece, slot), end = start + slot.length;
      if (piece.ties[i]) notes.at(-1).end = end;
      else notes.push({ n: piece.answer[i], start, end });
    });
    return notes;
  });
}
const heardAt = (notes, time) => notes.find((r) => r.n && r.start <= time && time < r.end) ?? null;
const beforeIt = (notes, r) => notes.find((x) => x.end === r.start && x.n);
const afterIt = (notes, r) => notes.find((x) => x.start === r.end && x.n);
const steps = (from, to) => (from && to ? to.n.step - from.n.step : null);

// Each { bar, id, voices } is a place that departs from the rules of the two-voice and four-voice parts of the course.
// A dissonance counts as treated when one of its two notes passes, or is held from a consonance and steps down:
// it is enough that the note was a consonance just before, as in js/imitation.js. Fourths and
// diminished fifths between upper voices are free: what matters is how each of them stands to the lowest note.
function departures(piece) {
  const sung = sungIn(piece), found = [];
  const barAt = (time) => piece.measures.findLastIndex((begin) => begin <= time);
  const add = (id, time, ...voices) => found.push({ bar: barAt(time) + 1, id, voices: voices.map((v) => piece.names[v]).join(' ') });
  const passes = (notes, r) => {
    const into = steps(beforeIt(notes, r), r), out = steps(r, afterIt(notes, r)), size = r.end - r.start;
    if (piece.measures.includes(r.start) || Math.abs(into) !== 1 || size > HALF) return false;
    return Math.abs(out) === 1 || (into === -1 && out === -2 && size === QUARTER); // the last is the cambiata
  };
  const stepsDown = (notes, r) => {
    let next = afterIt(notes, r);
    for (let left = QUARTER; next && left >= 0; next = afterIt(notes, next)) {
      if (steps(r, next) === -1) return true;
      left -= next.end - next.start;
    }
    return false;
  };
  const times = [...new Set(sung.flatMap((notes) => notes.map((r) => r.start)))].sort((a, b) => a - b);
  const clash = (i, j, time) => {
    const all = sung.map((notes) => heardAt(notes, time)), [a, b] = [all[i], all[j]];
    if (!a || !b) return false;
    const low = all.filter(Boolean).reduce((x, y) => (y.n.midi < x.n.midi ? y : x)), iv = interval(a.n, b.n);
    if (iv.kind !== 'dissonant') return false;
    return !([4, 5].includes(iv.simple) && a !== low && b !== low);
  };
  for (const time of times) for (let i = 0; i < sung.length; i++) for (let j = i + 1; j < sung.length; j++) {
    const pair = [i, j], now = pair.map((v) => heardAt(sung[v], time)), was = pair.map((v) => heardAt(sung[v], time - EIGHTH / 2));
    if (!now.every(Boolean)) continue;
    const isNew = now.map((r) => r.start === time);
    if (clash(i, j, time) && isNew.some(Boolean)) {
      const passing = now.some((r, k) => isNew[k] && passes(sung[pair[k]], r));
      const held = now.some((r, k) => !isNew[k] && [r.start, time - EIGHTH / 2].some((before) => !clash(i, j, before)) && stepsDown(sung[pair[k]], r));
      if (!passing && !(held && time % HALF === 0)) add('dissonance', time, i, j);
    }
    if (!was.every(Boolean)) continue;
    if (pair.some((_, k) => isNew[1 - k] && was[k].end >= time && contradicts(was[k].n, now[1 - k].n))) add('cross relation', time, i, j);
    if (!isNew.every(Boolean)) continue;
    const from = interval(was[0].n, was[1].n), to = interval(now[0].n, now[1].n);
    if (to.kind === 'perfect' && perfectAgain(from, to) && sameWay(motion(was[0].n, now[0].n, was[1].n, now[1].n))) add('parallel', time, i, j);
  }
  sung.forEach((notes, v) => notes.forEach((r) => {
    const before = r.n && beforeIt(notes, r);
    if (before && before.n.midi !== r.n.midi && leapMark(before.n, r.n)?.level === 'mistake') add('leap', r.start, v);
  }));
  return found;
}

test('Palestrina keeps the rules, and Victoria leaves them only where the page says so', () => {
  const [palestrina, victoria] = pages['quartet5-real'].pieces.map((work) => departures(readPiece(work.voices)));
  assert.deepEqual(palestrina, []);
  assert.deepEqual(victoria, [
    { bar: 20, id: 'dissonance', voices: 'first third' }, // a note that comes early
    { bar: 28, id: 'cross relation', voices: 'first second' },
    { bar: 47, id: 'dissonance', voices: 'first fourth' }, // the fourth above the bass
  ]);
});

test('the questions about held dissonances and moving together in the four-voice pieces have all the right answers, and no others', () => {
  const [palestrina, victoria] = pages['quartet5-real'].pieces.map(({ voices, passages }) => ({ piece: readPiece(voices), passages }));
  const moments = (piece, [from, to]) => [...new Map(piece.slots.filter((s) => s.bar + 1 >= from && s.bar + 1 <= to).map(({ bar, at }) => [`${bar + 1 + at}`, { bar, at }])).entries()].sort((a, b) => a[0] - b[0]);
  const heldAgainstBass = (piece, bars) => moments(piece, bars).filter(([, m]) => {
    const now = placesAt(piece, m), bass = piece.answer[now[3]];
    return bass && now.slice(0, 3).some((i) => piece.answer[i] && piece.ties[i] && piece.slots[i].at === m.at && piece.slots[i].bar === m.bar && interval(bass, piece.answer[i]).kind === 'dissonant');
  }).map(([place]) => place);
  const [, held, chain] = palestrina.passages;
  assert.deepEqual(heldAgainstBass(palestrina.piece, held.bars), held.questions[0].any);
  assert.deepEqual(heldAgainstBass(palestrina.piece, chain.bars), chain.questions[0].all);
  const [together] = victoria.passages;
  const some = moments(victoria.piece, together.bars).find(([, m]) => new Set(placesAt(victoria.piece, m).map((i) => victoria.piece.slots[i].bar === m.bar && victoria.piece.slots[i].at === m.at)).size > 1);
  assert.equal(some[0], together.questions[0].any[0]);
});

test('in three voices Palestrina keeps the rules, and Byrd leaves them only where the page says so', () => {
  const [palestrina, byrd] = pages['trio5-real'].pieces.map((work) => departures(readPiece(work.voices)));
  assert.deepEqual(palestrina, []);
  assert.deepEqual(byrd, [
    { bar: 13, id: 'cross relation', voices: 'first second' },
    { bar: 13, id: 'dissonance', voices: 'second third' }, // the leap to the seventh
    { bar: 29, id: 'dissonance', voices: 'first second' }, // the F that comes early
    { bar: 29, id: 'dissonance', voices: 'second third' },
    { bar: 29, id: 'dissonance', voices: 'second third' }, // and is sung again, a fourth above the lowest voice
  ]);
});

test('in Byrd the voices begin where the question about the shared melody says', () => {
  const { voices, passages: [{ questions: [{ all }] }] } = pages['trio5-real'].pieces[1], piece = readPiece(voices);
  const entries = piece.tracks.map((slots, v) => slots.find((_, k) => piece.answer[piece.starts[v] + k])).map((s) => `${s.bar + 1 + s.at}`);
  assert.deepEqual(entries.sort((a, b) => a - b).slice(1), all);
});

// Each note of a voice with its place as on the page, its length with what it is held over, and null for a rest.
function lineOf(piece, name) {
  const v = piece.names.indexOf(name), line = [];
  piece.tracks[v].forEach((slot, k) => {
    const i = piece.starts[v] + k;
    if (piece.ties[i]) line.at(-1).length += slot.length;
    else line.push({ n: piece.answer[i], place: slot.bar + 1 + slot.at, length: slot.length });
  });
  return line;
}

test('where a question asks how far a copy goes, it is exact up to its last note and no further', () => {
  let count = 0;
  for (const [id, page] of Object.entries(pages)) for (const work of [...(page.pieces ?? []), ...(page.duets ?? [])]) {
    if (typeof work.voices !== 'object') continue;
    for (const { ask, all, copy, colour } of work.passages.flatMap((p) => p.questions ?? [p])) {
      if (!copy) continue;
      count += 1;
      const piece = readPiece(work.voices), from = (name, place) => {
        const line = lineOf(piece, name);
        return line.slice(line.findIndex((x) => x.place === Number(place)));
      };
      const first = from(copy.of, copy.from), second = from(copy.by, all[0]), last = second.findIndex((x) => x.place === Number(all[1]));
      const apart = first[0].n.step - second[0].n.step;
      const same = (k) => (first[k].n && second[k].n ? first[k].n.step - second[k].n.step === apart : first[k].n === second[k].n);
      assert.ok(last > 0, `${id}: ${ask}`);
      const changed = second.slice(0, last + 1).filter((_, k) => !same(k)).length;
      assert.equal(changed, copy.except ?? 0, `${id}: ${ask}`);
      // Where both rest, the phrase is over. Otherwise the next note is another one.
      if (!copy.goesOn) assert.ok(!same(last + 1) || !first[last + 1].n, `${id}: ${ask} goes on`);
      assert.deepEqual(colour[copy.by], [`${all[0]}-${all[1]}`], `${id}: ${ask}`);
      assert.equal(colour[copy.of][0], `${copy.from}-${first[last].place}`, `${id}: ${ask}`);
    }
  }
  assert.ok(count > 10);
});

test('in the fugue in E minor the voices run in octaves exactly from the first to the last moment that the questions ask for', () => {
  const [{ voices, passages }] = pages['fugue2-real'].pieces, piece = readPiece(voices);
  const together = (place) => {
    const [a, b] = ['first', 'second'].map((name) => lineOf(piece, name).find((x) => x.place === place && x.n));
    return Boolean(a && b && (a.n.midi - b.n.midi) % 12 === 0);
  };
  const runs = passages.flatMap((p) => p.questions).filter((q) => /octaves|together/.test(q.ask));
  assert.equal(runs.length, 2);
  for (const { all } of runs) {
    const [begin, end] = all.map(Number), moments = momentsOf(piece, Math.floor(begin) - 1, Math.ceil(end) + 1).map(Number);
    assert.ok(moments.filter((m) => m >= begin && m <= end).every(together));
    assert.ok(!together(moments.findLast((m) => m < begin)) && !together(moments.find((m) => m > end)));
  }
});

test('in Bach’s “Allein Gott” the first notes of the beats make five sixths in a row, and the lowest notes climb by half steps', () => {
  const [, { voices, passages }] = pages['species3-real'].pieces, piece = readPiece(voices);
  const [sixths, climb] = passages.flatMap((p) => p.questions).filter((q) => q.hear);
  const intervals = sixths.hear.places.map((place) => interval(...placesAt(piece, momentOf(place)).map((i) => piece.answer[i]).reverse()).label);
  assert.deepEqual(intervals.map((label) => (label.slice(1) - 1) % 7 + 1), [3, 6, 6, 6, 6, 6]);
  assert.deepEqual(sixths.all, sixths.hear.places.slice(1));
  const midi = climb.all.map((place) => piece.answer[placesAt(piece, momentOf(place))[1]].midi);
  assert.deepEqual(midi, midi.map((_, k) => midi[0] + k));
  assert.deepEqual(climb.all, climb.hear.places);
});

test('in Scheidt the shape, the sixths and the dissonances are where the questions say, and every dissonance passes', () => {
  const [{ voices, passages }] = pages['species3-real'].pieces, piece = readPiece(voices);
  const [shape, sixths, clashes] = passages.flatMap((p) => p.questions);
  const bass = piece.tracks[1].map((s, k) => ({ bar: s.bar + 1, at: s.at, place: String(s.bar + 1 + s.at), n: piece.voices[1][k] }));
  const moves = (bar) => bass.filter((x) => x.bar === bar).map(({ n }, _, all) => n.step - all[0].n.step).join(' ');
  const bars = piece.tracks[1].map((s) => s.bar + 1).filter((bar, i, all) => all.indexOf(bar) === i);
  assert.equal(moves(1), '0 -2 1 0');
  assert.deepEqual(bars.filter((bar) => bar > 1 && moves(bar) === moves(1)).map(String), shape.all);

  const sixth = (place) => (between(piece, place, 'second', 'first').number - 1) % 7 === 5;
  assert.equal(sixths.hear.places.at(-1), sixths.any[0]);
  assert.ok(sixths.hear.places.slice(0, -1).every(sixth) && !sixth(sixths.any[0]));

  const found = bass.filter(({ place, bar, at }) => piece.answer[placesAt(piece, { bar: bar - 1, at })[0]] && between(piece, place, 'second', 'first').kind === 'dissonant');
  for (const x of found) {
    const i = bass.indexOf(x), into = x.n.step - bass[i - 1].n.step;
    assert.ok(x.at > 0 && Math.abs(into) === 1 && bass[i + 1].n.step - x.n.step === into, x.place);
  }
  const [{ bars: [from, to] }] = passages.slice(1);
  const here = found.filter(({ bar }) => bar >= from && bar <= to);
  assert.deepEqual(here.map(({ place }) => place), clashes.all);
  assert.ok(here.every((x) => bass[bass.indexOf(x) - 1].n.step < x.n.step)); // all upwards, as the page says
});

test('in Pergolesi the questions about held dissonances between the singers have all the right answers, and no others', () => {
  const [{ voices, passages }] = pages['trio4-real'].pieces;
  const piece = readPiece(voices);
  const places = [...new Set(piece.slots.map(({ bar, at }) => bar + at))].sort((a, b) => a - b);
  const held = places.filter((time) => {
    const bar = Math.floor(time), now = placesAt(piece, { bar, at: time - bar }).slice(0, 2), [a, b] = now.map((i) => piece.answer[i]);
    const holds = now.map((i) => piece.slots[i].bar + piece.slots[i].at < time || piece.ties[i]);
    // one singer holds, the other begins a new note against it, and the held one steps down next
    return a && b && holds[0] !== holds[1] && interval(a, b).kind === 'dissonant' && steps(...now.flatMap((i, v) => {
      if (!holds[v]) return [];
      let next = i + 1;
      while (piece.ties[next]) next += 1;
      return [{ n: piece.answer[i] }, piece.answer[next] && { n: piece.answer[next] }];
    })) === -1;
  }).map((time) => String(time + 1));
  const [chain, last] = passages;
  assert.deepEqual(held, [...chain.questions[0].all, ...last.questions[0].any]);
});

test('in the Bach chorale every held dissonance is prepared, clashes, and steps down in the voice that holds it', () => {
  const [{ voices, passages: [{ questions: [{ all, chains }] }] }] = pages['quartet4-real'].pieces;
  const piece = readPiece(voices);
  assert.deepEqual([...all].sort(), Object.keys(chains).sort()); // the order of the list is the order in the music
  for (const [clash, { from, to, voices: [held, against] }] of Object.entries(chains)) {
    const at = (place, name) => {
      const time = Number(place) - 1, bar = Math.floor(time);
      return placesAt(piece, { bar, at: time - bar })[piece.names.indexOf(name)];
    };
    const kind = (place) => interval(...[at(place, against), at(place, held)].map((i) => piece.answer[i]).sort((a, b) => a.midi - b.midi)).kind;
    const [before, now, after] = [from, clash, to].map((place) => piece.answer[at(place, held)]);
    assert.ok(piece.ties[at(clash, held)], clash);
    assert.equal(before.midi, now.midi, clash);
    assert.equal(steps({ n: now }, { n: after }), -1, clash);
    assert.equal(kind(clash), 'dissonant', clash);
    assert.notEqual(kind(from), 'dissonant', clash);
    assert.notEqual(kind(to), 'dissonant', clash);
  }
});

// What the questions on the pages say, checked against the notes.
const between = (piece, place, low, high) => {
  const time = Number(place) - 1, bar = Math.floor(time), at = placesAt(piece, { bar, at: time - bar });
  return interval(...[low, high].map((name) => piece.answer[at[piece.names.indexOf(name)]]).sort((a, b) => a.midi - b.midi));
};
const momentsOf = (piece, from, to) => [...new Set(piece.slots.filter((s) => s.bar + 1 >= from && s.bar + 1 <= to).map((s) => s.bar + 1 + s.at))].sort((a, b) => a - b).map(String);

test('in Pachelbel the dissonances that the question asks for are all there are', () => {
  const [{ voices, passages: [{ questions: [, clashes] }] }] = pages['canon-real'].pieces;
  const piece = readPiece(voices);
  assert.deepEqual(momentsOf(piece, 5, 8).filter((p) => between(piece, p, 'fourth', 'first').kind === 'dissonant'), clashes.all);
});

test('in the Goldberg canon each chain clashes and comes to rest in the two upper voices', () => {
  const [, { voices, passages: [{ questions: [, { all, chains }] }] }] = pages['canon-real'].pieces;
  const piece = readPiece(voices);
  assert.deepEqual(all, Object.keys(chains));
  for (const [clash, { from, to }] of Object.entries(chains)) {
    assert.equal(between(piece, clash, 'second', 'first').kind, 'dissonant', clash);
    for (const place of [from, to]) assert.notEqual(between(piece, place, 'second', 'first').kind, 'dissonant', place);
  }
});

test('in Tallis the outer voices make a fifth or an octave where the question says', () => {
  const [{ voices, passages: [{ questions: [{ all }] }] }] = pages['quartet1-real'].pieces;
  const piece = readPiece(voices);
  assert.deepEqual(momentsOf(piece, 1, 4).filter((p) => /^P(1|5|8|12|15|19|22)$/.test(between(piece, p, 'fourth', 'first').label)), all);
});

test('in the chorale from the St Matthew Passion the questions point at the notes that they name', () => {
  const [, plain, { voices, passages: [{ questions }] }] = pages['quartet4-real'].pieces;
  const piece = readPiece(voices);
  const heard = (place, name) => {
    const time = Number(place) - 1, bar = Math.floor(time);
    return piece.answer[placesAt(piece, { bar, at: time - bar })[piece.names.indexOf(name)]].name;
  };
  const [leaps, changed, last] = questions;
  assert.deepEqual(leaps.all.map((place) => heard(place, 'fourth')), ['F#2', 'G#2']);
  const found = new Set();
  for (const name of piece.names) lineOf(piece, name).forEach(({ n, place }, i, line) => {
    const before = line[i - 1]?.n;
    if (n && before && before.step === n.step && before.midi !== n.midi) found.add(`${place}`);
  });
  assert.deepEqual([...found].sort((a, b) => a - b), changed.all);
  assert.equal(heard(last.any[0], 'third'), 'G#3');
  assert.deepEqual(['first', 'second', 'third', 'fourth'].map((name) => heard(last.any[0], name)), ['E4', 'B3', 'G#3', 'E2']);
  assert.equal(readPiece(plain.voices).measures.length, piece.measures.length);
});

test('in the Bach chorales every bar but the upbeat and the last one is full', () => {
  for (const { voices } of pages['quartet4-real'].pieces) {
    const { measures } = readPiece(voices);
    measures.slice(2, -1).forEach((start, k) => assert.equal(start - measures[k + 1], 1, `bar ${k + 1}`));
  }
});

test('a tap on a note that still sounds counts, and a later note does not', () => {
  const piece = readPiece(pages['trio4-real'].pieces[0].voices), singers = ['first', 'second'];
  const at = (bar, late) => ({ bar, at: late });
  assert.ok(stillSounds(piece, at(2, 0), at(2, 0.125), singers)); // the next eighth of the bass, under the same clash
  assert.ok(stillSounds(piece, at(1, 0.5), at(1, 0.625), singers));
  assert.ok(!stillSounds(piece, at(2, 0), at(2, 0.25), singers)); // the held note has stepped down
  assert.ok(!stillSounds(piece, at(2, 0), at(1, 0.5), singers)); // and before it began
});

test('where a question asks for one note of a moment, that note begins there', () => {
  for (const [id, page] of Object.entries(pages)) for (const work of [...(page.pieces ?? []), ...(page.duets ?? [])]) {
    if (typeof work.voices === 'undefined') continue;
    const piece = readPiece(work.voices);
    for (const { ask, any, all, entering, chains } of work.passages.flatMap((p) => p.questions ?? [p])) {
      if (!entering) continue;
      assert.deepEqual(Object.keys(entering).sort(), [...(all ?? any)].sort(), `${id}: ${ask}`);
      for (const [place, voices] of Object.entries(entering)) {
        const bar = Math.floor(Number(place)) - 1, late = Number(place) % 1;
        for (const voice of [voices].flat()) {
          assert.ok(beginsAt(piece, { bar, at: late }, voice), `${id} ${place} ${voice}`);
          // The held note of a chain is never the one that is asked for.
          if (chains) assert.ok(!beginsAt(piece, { bar: Math.floor(Number(chains[place].from)) - 1, at: Number(chains[place].from) % 1 }, voice) || chains[place].voices.includes(voice));
        }
      }
    }
  }
});

test('in Pergolesi the other singer was already sounding when the note to click comes in', () => {
  const [{ voices, passages }] = pages['trio4-real'].pieces, piece = readPiece(voices);
  for (const { any, all, entering } of passages.flatMap((p) => p.questions)) for (const place of any ?? all) {
    const other = entering[place] === 'first' ? 'second' : 'first';
    assert.ok(!beginsAt(piece, { bar: Math.floor(Number(place)) - 1, at: Number(place) % 1 }, other), `${place}`);
  }
});

test('in Pergolesi every new note that clashes with the other singer’s is an answer, or is said to be only passing', () => {
  const [{ voices, passages }] = pages['trio4-real'].pieces, piece = readPiece(voices);
  const singers = ['first', 'second'];
  for (const { bars: [from, to], questions } of passages) {
    const known = new Set(questions.flatMap((q) => [...(q.any ?? q.all), ...Object.keys(q.also ?? {})]).map(Number));
    const found = [];
    for (let bar = from - 1; bar < to; bar++) for (let at = 0; at < 1; at += 0.125) {
      const now = placesAt(piece, { bar, at });
      const [a, b] = singers.map((_, v) => piece.answer[now[v]]);
      const begins = singers.map((name) => beginsAt(piece, { bar, at }, name));
      if (a && b && begins[0] !== begins[1] && interval(a, b).kind === 'dissonant') found.push(bar + 1 + at);
    }
    assert.deepEqual(found, [...known].sort((x, y) => x - y));
  }
});
