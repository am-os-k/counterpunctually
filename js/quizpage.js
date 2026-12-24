// The page that asks the questions of quiz.js, one at a time.

import { $, $$, store, el, fill, markPassed, startPage } from './page.js';
import { ui, words, lessons, intervals, speciesExercises, titleOf, kindOf, lessonOf, nextLink } from './content.js';
import { lessonRows } from './lists.js';
import { makeQuestions, problemOf, CHOICES } from './quiz.js';
import { interval, pretty } from './music.js';
import { motion } from './species1.js';
import { makeExample, stopExample } from './example.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const wanted = new URLSearchParams(location.search).get('quiz');
const quiz = intervals.find((e) => e.quiz && e.id === wanted) ?? intervals[0];
store.set('last', quiz.id);
const text = lessons.quiz;

let left = makeQuestions(quiz, speciesExercises); // the first one is on the screen
let given = null; // your answer, until you go on
let example;

const intervalName = (iv) => `${words.quality[iv.quality]} ${words.number[iv.number]}`;
const withArticle = (name) => (/^(aug|oct|ele)/.test(name) ? 'an ' : 'a ') + name;

function why({ lower, upper, answer }) {
  const names = lower.map((n, i) => {
    const iv = interval(n, upper[i]);
    return fill(text.isInterval, { upper: pretty(upper[i]), lower: pretty(n), anInterval: withArticle(intervalName(iv)), kind: words.kind[iv.kind] });
  });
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
  stopExample();
  if (!left.length) {
    markPassed(quiz.id);
    drawMenu();
    const again = el('button', '', text.restart);
    again.onclick = () => { left = makeQuestions(quiz, speciesExercises); draw(); };
    $('#quiz').replaceChildren(el('section', 'card quiz-panel', el('h2', 'good', text.done), el('p', '', nextLink(quiz)), again));
    return;
  }
  const question = left[0];
  const names = (notes) => notes.map((n) => n.name);
  example = makeExample({ notes: names(question.upper), cantus: names(question.lower), labels: given !== null });
  const right = given === question.answer;
  const buttons = CHOICES[quiz.quiz].map((id) => {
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
  $('#quiz').replaceChildren(
    listening ? el('section', 'card quiz-panel', listen) : '', example.node,
    el('section', 'card quiz-panel',
      el('h2', '', text.ask[quiz.quiz], el('span', 'soft count', fill(text.left, { count: left.length }))),
      el('div', 'reasons', ...buttons),
      ...(given === null ? [] : [
        el('p', '', el('strong', right ? 'good' : 'bad', right ? text.right : fill(text.wrong, { answer: text.answers[question.answer].toLowerCase() })), ' ', why(question), right ? '' : ' ' + text.again),
        next,
      ])),
  );
  if (!listening) example.draw();
  if (given !== null) next.scrollIntoView({ block: 'nearest' });
}

const drawMenu = () => $('#exercises nav').replaceChildren(...lessonRows(lessonOf(quiz).part.id, quiz));

await startPage(ui, () => left.length && !example.node.hidden && example.draw());
document.title = titleOf(quiz) + ' · ' + ui.appName;
$('#title').textContent = titleOf(quiz);
$('#source').textContent = kindOf(quiz);
$('#mode-help').textContent = (quiz.byEar ? text.byEarHelp + ' ' : '') + text.help;
drawMenu();
draw();

document.addEventListener('click', (e) => $$('.popup').forEach((menu) => { if (!menu.contains(e.target)) menu.open = false; }));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $$('.popup').forEach((menu) => (menu.open = false));
  if ($('#dialog').open || !left.length || e.target.matches('button, a, summary')) return;
  const number = Number(e.key);
  const choice = $$('.reasons button')[number - 1];
  if (e.key === ' ') { e.preventDefault(); example.play(); }
  else if (e.key === 'Enter') $('.quiz-panel > button.main:not(.listen)')?.click();
  else if (choice && !choice.disabled) choice.click();
});
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => left.length && !example.node.hidden && example.draw(), 100); });
