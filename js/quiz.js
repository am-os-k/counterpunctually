// Short questions about one or two bars, taken from Fux's exercises. Every time there are new ones.

import { note, interval } from './music.js';
import { makeExercise, motion } from './species1.js';
import { leapMark } from './melody.js';

export const CHOICES = {
  number: [3, 4, 5, 6, 7, 8, 10],
  kind: ['perfect', 'imperfect', 'dissonant'],
  motion: ['contrary', 'oblique', 'similar', 'parallel'],
  allowed: ['yes', 'no'],
  problem: ['fine', 'dissonance', 'fourth', 'parallelPerfect', 'hiddenPerfect'],
};

// What is wrong with the move from one pair of notes to the next, or "fine".
export function problemOf(lower, upper) {
  const [before, after] = [0, 1].map((i) => interval(lower[i], upper[i]));
  if (after.kind === 'dissonant') return after.simple === 4 && after.quality === 'P' ? 'fourth' : 'dissonance';
  const how = motion(lower[0], lower[1], upper[0], upper[1]);
  if (after.kind !== 'perfect' || !['similar', 'parallel'].includes(how)) return 'fine';
  return before.kind === 'perfect' && before.simple === after.simple ? 'parallelPerfect' : 'hiddenPerfect';
}

export function answerOf(type, lower, upper) {
  const iv = interval(lower[0], upper[0]);
  if (type === 'number') return iv.number;
  if (type === 'kind') return iv.kind;
  if (type === 'motion') return motion(lower[0], lower[1], upper[0], upper[1]);
  const problem = problemOf(lower, upper);
  return type === 'problem' ? problem : problem === 'fine' ? 'yes' : 'no';
}

export function shuffled(list, random) {
  const mixed = [...list];
  for (let k = mixed.length - 1; k > 0; k--) {
    const other = Math.floor(random() * (k + 1));
    [mixed[k], mixed[other]] = [mixed[other], mixed[k]];
  }
  return mixed;
}
// Each of these answers about equally often, in any order.
export const spread = (answers, count, random) => shuffled(Array.from({ length: count }, (_, k) => answers[k % answers.length]), random);

// data: { quiz, count }. Returns [{ lower, upper, answer }], each kind of answer about equally often.
export function makeQuestions({ quiz: type, count }, exercises, random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const above = exercises.filter((e) => e.position === 'above').map(makeExercise);
  const bars = type === 'number' || type === 'kind' ? 1 : 2;

  // Two neighbouring bars by Fux. The last note is changed until the answer is the one we want.
  function question(wanted) {
    for (;;) {
      const ex = pick(above);
      const i = Math.floor(random() * (ex.cantus.length - bars));
      const lower = ex.cantus.slice(i, i + bars), upper = ex.answer.slice(i, i + bars);
      const low = lower.at(-1).step;
      const white = Array.from({ length: 10 }, (_, k) => low + k).map((step) => note('CDEFGAB'[step % 7] + Math.floor(step / 7)));
      upper[bars - 1] = pick(type === 'motion' ? [upper[bars - 1], ...white] : white);
      if (upper.some((n, k) => n.alter || n.midi < lower[k].midi)) continue;
      const kinds = upper.map((n, k) => interval(lower[k], n));
      if (type === 'motion' && kinds.some((iv) => iv.kind === 'dissonant')) continue;
      if (type === 'number' && kinds[0].kind === 'dissonant' && ![4, 7].includes(kinds[0].number)) continue;
      if (bars === 2) {
        if (kinds[0].kind === 'dissonant') continue;
        if (upper[0].midi === upper[1].midi && lower[0].midi === lower[1].midi) continue;
        if (leapMark(upper[0], upper[1])) continue; // the leap itself must not be the mistake
      }
      if (answerOf(type, lower, upper) === wanted) return { lower, upper, answer: wanted };
    }
  }

  const used = new Set();
  return spread(CHOICES[type], count, random).map((wanted) => {
    for (let tries = 0; ; tries++) {
      const q = question(wanted);
      const name = [...q.lower, ...q.upper].map((n) => n.name).join(' ');
      if (used.has(name) && tries < 50) continue;
      used.add(name);
      return q;
    }
  });
}
