// The questions of the mixed review, made from what the course already has: the lines with mistakes, the short
// questions, and the answers of the old teachers with one note taken out. See js/review.js for which ones come up.

import { subjects, words, answered, heard, byFux, speciesExercises, melodies } from './content.js';
import { isDrill } from './page.js';
import { makeDrill, guessBar } from './drills.js';
import { choicesHere } from './reasons.js';
import { excerptOf, makeHeard, KINDS } from './listen.js';
import { makeQuestions, shuffled, CHOICES } from './quiz.js';
import { pretty } from './music.js';
import * as species1 from './species1.js';
import * as shorter from './shorter.js';
import * as melody from './melody.js';

const itemsOf = (subject) => subject.steps.flatMap((step) => [...step.items, ...step.groups.flatMap((g) => g.items)]).filter(Boolean);
const two = (rules) => ({ cantus: { rules: melody, make: melody.makeMelody }, species1: { rules: species1, make: species1.makeExercise } }[rules] ?? { rules: shorter, make: shorter.makeExercise });
// The answers that a note can be taken out of. With three or four voices, and in fifth species, there are none here.
const NOTES = {
  cantus: () => melodies.filter((e) => e.blank !== 'all'),
  species1: () => answered[1], species2: () => answered[2], species3: () => answered[3], species4: () => answered[4],
};

// A drill of the course, and for each of its mistakes the one place where it is. Lists of an old teacher's own
// mistakes and the harmony branch are left out.
function drillsOf(subject) {
  return itemsOf(subject).filter((e) => !e.reading && isDrill(e) && !e.list).map((data) => ({ data, subject }));
}

// One card for each idea that the finished subjects have something to ask about.
export function cardsOf(list) {
  const cards = new Map();
  const add = (id, type, source, more) => {
    if (!cards.has(id)) cards.set(id, { id, type, sources: [], ...more });
    cards.get(id).sources.push(source);
  };
  for (const subject of list) {
    for (const source of drillsOf(subject)) {
      const drill = makeDrill(source.data, byFux);
      for (const id of new Set(drill.mistakes.map((m) => m.id))) {
        if (words.reasons[id] && (drill.choices ?? []).includes(id)) add('m-' + id, 'mistake', source, { mark: id });
      }
    }
    for (const data of itemsOf(subject).filter((e) => e.quiz)) add('q-' + data.quiz, 'ear', { data, subject }, { quiz: data.quiz });
    if (NOTES[subject.id]) add('n-' + subject.id, 'note', { subject }, { subject });
  }
  return [...cards.values()];
}

const any = (list, random) => list[Math.floor(random() * list.length)];
const names = (notes) => notes.map((n) => n?.name ?? null);
const slotsOfDrill = (drill) => drill.slots ?? drill.draft.map((_, bar) => ({ bar, at: 0, length: 1 }));

const sourceOf = (data) => data.right ?? byFux.find((e) => e.id === data.from);

// What js/example.js needs to show a line with its mistakes.
export function pictureOf(ex, line, slots, data) {
  const { signature = 0 } = ex;
  if (ex.melody) return { notes: names(line), signature };
  if (ex.imitation) {
    const source = sourceOf(data);
    const { voices, leads, part, canon, fugue, final } = source;
    return { voices: { ...voices, ...data.voices }, leads, part, fugue, final, signature, ...(canon && { canon: { ...canon, loose: data.loose } }) };
  }
  const whole = (notes) => ({ slots: notes.map((_, bar) => ({ bar, at: 0, length: 1 })), notes });
  let piece;
  if (ex.trio) {
    const voices = ex.names.map((name, voice) => {
      if (!ex.own.includes(voice)) return { slots: ex.tracks[voice], notes: ex.voices[voice] };
      const places = [...slots.keys()].filter((i) => slots[i].voice === voice);
      return { slots: places.map((i) => slots[i]), notes: places.map((i) => line[i]) };
    });
    piece = { e: ex, names: ex.names, signature, moving: ex.moving, species: ex.trio, voices };
  } else {
    const species = ex.swapped ? 5 : ex.species ?? 1;
    const own = { slots, notes: line }, given = whole(ex.cantus);
    piece = { e: ex, names: null, signature, moving: ex.above ? 0 : 1, species, voices: ex.above ? [own, given] : [given, own] };
  }
  const bars = Math.max(...piece.voices.map((v) => v.slots.at(-1).bar)) + 1;
  const swap = data && sourceOf(data)?.swap;
  const picture = { ...excerptOf(piece, 0, bars), ...(swap && { swap }) };
  // Notes of set lengths take less room without a rhythm of their own, so that more of the line is in view. Only when
  // every note stands where the species has it.
  if (!ex.trio && !ex.swapped && (ex.species ?? 1) < 5) {
    const { species = 1 } = ex;
    const short = species === 1 ? undefined : species === 4 ? 'held' : species === 3 ? 4 : slots[0].at ? 'rest' : 2;
    const usual = species === 1 ? whole(ex.cantus).slots : shorter.slotsOf(ex.cantus.length, short === 'rest' || short === 'held', species === 3 ? 4 : 2);
    const same = usual.length === slots.length && usual.every((s, i) => s.bar === slots[i].bar && s.at === slots[i].at && s.length === slots[i].length);
    const { rhythm, start, struck, ...plain } = picture;
    if (same) return { ...plain, ...(short && { slots: short }) };
  }
  return picture;
}

// The same picture with this bar in red.
export function marked(picture, drill, bar) {
  const slots = slotsOfDrill(drill);
  if (drill.ex.trio || drill.ex.imitation) return { ...picture, bars: [bar + 1] };
  const notes = [...slots.keys()].filter((i) => slots[i].bar === bar).map((i) => i + 1);
  return { ...picture, bars: notes, ...(picture.swap && { swapBars: notes }) };
}

// A line with a mistake. "find": say which bar it is in. "rule": the bar is shown, say what is wrong with it.
function mistakeQuestion(card, random) {
  for (const { data } of shuffled(card.sources, random)) {
    const drill = makeDrill(data, byFux);
    const slots = slotsOfDrill(drill);
    const mistake = any(drill.mistakes.filter((m) => m.id === card.mark && m.bar !== null), random);
    if (!mistake) continue;
    const picture = pictureOf(drill.ex, drill.draft, slots, data);
    const form = random() < 0.5 ? 'find' : 'rule';
    if (form === 'rule') {
      guessBar(drill, mistake.bar);
      if (!drill.asking) continue;
      const choices = shuffled(choicesHere(drill, drill.choices), random);
      if (choices.length < 2) continue;
      return { form, drill, data, picture: marked(picture, drill, slots[mistake.bar].bar), choices, bar: slots[mistake.bar].bar };
    }
    return { form, drill, data, picture, bar: slots[mistake.bar].bar };
  }
  return null;
}

// The place that stands for a bar, to hand to guessBar.
export const placeInBar = (drill, bar) => (drill.slots ? drill.slots.findIndex((s) => s.bar === bar) : bar);
// The number printed above the score.
export const numberOfBar = (ex, bar) => bar + (ex.begin ? 0 : 1);

// One of the short questions, from any of the answers that it can have.
function earQuestion(card, random) {
  const { data } = any(card.sources, random);
  const answers = data.answers ?? (KINDS[data.quiz] ?? { answers: CHOICES[data.quiz] }).answers;
  const all = { ...data, count: answers.length };
  const questions = data.from ? makeHeard(all, heard[data.from], random) : makeQuestions(all, speciesExercises, random);
  const question = any(questions, random);
  return { form: 'ear', quiz: data, answers, question };
}

// An answer of an old teacher with one note missing. Only one of the notes on offer keeps every rule.
export function noteQuestion({ subject }, random = Math.random) {
  const { rules, make } = two(subject.id);
  for (const source of shuffled(NOTES[subject.id](), random)) {
    const ex = make(source);
    const line = ex.answer;
    if (!line || !line.every(Boolean)) continue;
    const slots = ex.slots ?? line.map((_, bar) => ({ bar, at: 0, length: 1 }));
    const places = shuffled([...line.keys()].slice(1, -1), random).filter((i) => !ex.given?.[i] && line[i].name !== 'r'
      && line[i - 1].midi !== line[i].midi && line[i + 1].midi !== line[i].midi); // not a held note
    for (const i of places.slice(0, 3)) {
      if (!rules.judge(ex, line, i, line[i]).allowed) continue;
      const wrong = shuffled(rules.candidates(ex, i).filter((n) => n.midi !== line[i].midi && Math.abs(n.step - line[i].step) <= 5), random)
        .map((n) => ({ n, reasons: rules.judge(ex, line, i, n).reasons.filter((m) => m.id !== 'deadEnd' && words.marks[m.id]) }))
        .filter((w, k, all) => w.reasons.length && pretty(w.n) !== pretty(line[i]) && all.findIndex((o) => o.reasons.length && pretty(o.n) === pretty(w.n)) === k).slice(0, 3); // no two buttons with the same name
      if (wrong.length < 3) continue;
      const full = pictureOf(ex, line, slots);
      const gap = { ...full, notes: full.notes.map((n, k) => (k === i ? null : n)) }; // "notes" is the line, "cantus" the given one
      const choices = [line[i], ...wrong.map((w) => w.n)].sort((a, b) => a.midi - b.midi);
      return { form: 'note', ex, picture: gap, full, bar: slots[i].bar, several: slots.filter((s) => s.bar === slots[i].bar).length > 1,
        place: slots.slice(0, i).filter((s) => s.bar === slots[i].bar).length + 1,
        right: line[i].name, choices: choices.map((n) => n.name), wrong: Object.fromEntries(wrong.map((w) => [w.n.name, w.reasons])) };
    }
  }
  return null;
}

export function questionFor(card, random = Math.random) {
  if (card.type === 'mistake') return mistakeQuestion(card, random);
  return card.type === 'ear' ? earQuestion(card, random) : noteQuestion(card, random);
}
