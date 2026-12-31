// The reason that stands under a short question once it is answered. For quiz.html and the mixed review.

import { fill } from './page.js';
import { words, lessons, t } from './content.js';
import { problemOf } from './quiz.js';
import { pairsOf, KINDS } from './listen.js';
import { interval, pretty } from './music.js';
import { motion } from './species1.js';

const text = lessons.quiz;

// With three or four voices there are intervals wider than a tenth. They are called by their simple names.
const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number > 10 ? (iv.simple === 1 ? 8 : iv.simple) : iv.number]}`;
const withArticle = (name) => (/^(aug|oct|ele)/.test(name) ? 'an ' : 'a ') + name;

const intervalSentence = (low, high) => {
  const iv = interval(low, high);
  return fill(text.isInterval, { upper: pretty(high), lower: pretty(low), anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] });
};

// What you heard, the intervals it is about, and where the bars come from.
export function whyHeard(quiz, question) {
  const { piece: { e }, bar, answer } = question;
  const pairs = pairsOf(question);
  const by = e.figure ? t('exerciseSource', e) : fill(e.book ? text.byIn : text.by, e);
  return [
    text.because[quiz.quiz][answer],
    ...new Set(pairs.map(([low, high]) => intervalSentence(low, high))),
    pairs.some(([low, high]) => ['P4', 'P11', 'P18'].includes(interval(low, high).label)) ? text.fourthLow : '',
    fill(KINDS[quiz.quiz].bars === 1 ? text.fromOne : text.from, { by, bar: bar + 1 }),
  ].filter(Boolean).join(' ');
}

export function why(quiz, { lower, upper, answer }) {
  const names = lower.map((n, i) => intervalSentence(n, upper[i]));
  const last = interval(lower.at(-1), upper.at(-1));
  if (last.label === 'P4') names.push(text.fourthNote);
  if (lower.length === 1) return names.join(' ');
  const how = motion(lower[0], lower[1], upper[0], upper[1]);
  if (quiz.quiz === 'motion') {
    const note = problemOf(lower, upper) === 'fine' ? '' : ' ' + fill(text.motionNotAllowed, { anInterval: withArticle(intervalName(last)) });
    return words.motion[how].text + note;
  }
  if (last.kind === 'dissonant') return names.slice(1).join(' ');
  if (last.kind === 'imperfect') return text.allowedInto;
  if (answer === 'yes' || answer === 'fine') return fill(text.allowedPerfect, { interval: words.number[last.number], motion: words.motion[how].name.toLowerCase() });
  const id = interval(lower[0], upper[0]).simple === last.simple ? 'parallelPerfect' : 'hiddenPerfect';
  return fill(words.marks[id].why, { interval: intervalName(last), anInterval: withArticle(intervalName(last)) });
}
