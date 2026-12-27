// The page that asks the questions of quiz.js and listen.js, one at a time.

import { $, $$, store, el, fill, markPassed, startPage } from './page.js';
import { ui, words, lessons, intervals, speciesExercises, answered, t, titleOf, titleOfPage, openItem, stepOf, onward } from './content.js';
import { drawPath } from './path.js';
import { makeQuestions, problemOf, CHOICES } from './quiz.js';
import { makeHeard, pairsOf, KINDS } from './listen.js';
import { interval, pretty } from './music.js';
import { motion } from './species1.js';
import { makeExample } from './example.js';
import { stopPlaying } from './player.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const quiz = await openItem((e) => e.quiz, intervals[0]);
const text = lessons.quiz;

// With "from" the questions are bars by the old teachers, from that kind of exercise.
const choices = quiz.answers ?? (KINDS[quiz.quiz] ?? { answers: CHOICES[quiz.quiz] }).answers;
const newQuestions = () => (quiz.from ? makeHeard(quiz, answered[quiz.from]) : makeQuestions(quiz, speciesExercises));
let left = newQuestions(); // the first one is on the screen
let given = null; // your answer, until you go on
let example;

// With three or four voices there are intervals wider than a tenth. They are called by their simple names.
const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number > 10 ? (iv.simple === 1 ? 8 : iv.simple) : iv.number]}`;
const withArticle = (name) => (/^(aug|oct|ele)/.test(name) ? 'an ' : 'a ') + name;

const intervalSentence = (low, high) => {
  const iv = interval(low, high);
  return fill(text.isInterval, { upper: pretty(high), lower: pretty(low), anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] });
};

// What you heard, the intervals it is about, and where the bars come from.
function whyHeard(question) {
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

function why({ lower, upper, answer }) {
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

function draw() {
  stopPlaying();
  if (!left.length) {
    markPassed(quiz.id);
    drawPath(quiz);
    const again = el('button', '', text.restart);
    again.onclick = () => { left = newQuestions(); draw(); };
    $('#quiz').replaceChildren(el('section', 'card quiz-panel', el('h2', 'good', text.done), el('div', 'onward', ...onward(quiz), again)));
    return;
  }
  const question = left[0];
  const names = (notes) => notes.map((n) => n.name);
  example = makeExample({ ...(question.excerpt ?? { notes: names(question.upper), cantus: names(question.lower) }), labels: given !== null });
  const right = given === question.answer;
  const buttons = choices.map((id) => {
    const button = el('button', given === null ? '' : id === question.answer ? 'right' : id === given ? 'missed' : '', text.answers[id]);
    button.disabled = given !== null;
    button.onclick = () => { given = id; draw(); };
    return button;
  });
  const next = el('button', 'main', text.next);
  next.onclick = () => {
    left.shift();
    if (!right) left.push(question);
    given = null;
    draw();
    if (quiz.byEar && left.length) example.play();
  };
  const listening = quiz.byEar && given === null;
  const listen = el('button', 'main listen', '▶ ' + text.listen);
  listen.onclick = () => example.play();
  example.node.hidden = listening;
  if (listening) example.controls.hidden = false;
  $('#quiz').replaceChildren(
    listening ? el('section', 'card quiz-panel listening', listen, example.controls) : '', example.node,
    el('section', 'card quiz-panel',
      el('h2', '', text.ask[quiz.quiz], el('span', 'soft count', fill(text.left, { count: left.length }))),
      el('div', 'reasons', ...buttons),
      ...(given === null ? [] : [
        el('p', '', el('strong', right ? 'good' : 'bad', right ? text.right : fill(text.wrong, { answer: text.answers[question.answer].toLowerCase() })), ' ', question.excerpt ? whyHeard(question) : why(question), right ? '' : ' ' + text.again),
        next,
      ])),
  );
  if (!listening) example.draw();
  if (given !== null) next.scrollIntoView({ block: 'nearest' });
}


await startPage(ui, () => left.length && !example.node.hidden && example.draw());
document.title = titleOfPage(quiz);
$('#title').textContent = titleOf(quiz);
$('#mode-help').textContent = (stepOf(quiz).items[0] === quiz ? stepOf(quiz).about + ' ' : '') + (quiz.byEar ? text.byEarHelp + ' ' : '') + text.help;
drawPath(quiz);
draw();

document.addEventListener('keydown', (e) => {
  if ($('#dialog').open || !left.length || e.target.matches('button, a, summary')) return;
  const number = Number(e.key);
  const choice = $$('.reasons button')[number - 1];
  if (e.key === ' ') { e.preventDefault(); example.play(); }
  else if (e.key === 'Enter') $('.quiz-panel > button.main:not(.listen)')?.click();
  else if (choice && !choice.disabled) choice.click();
});
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => left.length && !example.node.hidden && example.draw(), 100); });
