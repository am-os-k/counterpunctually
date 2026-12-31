// The mixed review (review.html): a few short questions from the subjects you have finished, one at a time.
// js/review.js says which ideas come up, js/review-questions.js makes the questions.

import { $, $$, store, el, fill, link, addressOf, startPage } from './page.js';
import { CHANNEL } from './build.js';
import { ui, words, lessons, subjects, finishedSubjects, REVIEW_NEEDS, ruleLink, t } from './content.js';
import { pickCards, after } from './review.js';
import { cardsOf, questionFor, marked, placeInBar, numberOfBar } from './review-questions.js';
import { why, whyHeard } from './quizwhy.js';
import { textOfMark } from './marktext.js';
import { guessBar, guessReason } from './drills.js';
import { makeExample } from './example.js';
import { stopPlaying } from './player.js';
import { pretty, note } from './music.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

// In the beta, review.html?try opens it on every subject, to try it out before two are finished.
const trying = CHANNEL !== '' || !document.querySelector('base') ? new URLSearchParams(location.search).has('try') : false;
const finished = trying ? subjects.filter((s) => !s.branch && s.steps.length && !s.unfinished) : finishedSubjects();

let questions = [], answers = []; // { card, right, question } for each question of the round
let number = 0, round = 0, answered = null, picked = null, example = null;
let cards = null;

const stateOf = (id) => store.get('review.' + id, undefined);

function newRound() {
  cards ??= cardsOf(finished);
  round = store.get('review.round', 0) + 1;
  questions = pickCards(cards, stateOf, round).map((card) => ({ card, question: questionFor(card) })).filter((q) => q.question);
  number = 0;
  answers = [];
  answered = picked = null;
  draw();
}

// Keeps what you knew of this idea.
function keep(right) {
  const { card, question } = questions[number];
  store.set('review.round', round);
  store.set('review.' + card.id, after(stateOf(card.id), right, round));
  answers.push({ card, question, right });
}

// ------------------------------------------------------------ the parts of a question

const voiceName = (ex) => (ex.names?.length === 4 ? ui.fourVoiceNames : ui.voiceNames);
// What the line with the mistake is called in an explanation.
const lineName = (ex, m) => (!ex.cantus ? t('lineAlone') : t('lineOf', { voice: ex.trio || ex.imitation ? voiceName(ex)[m.voices?.[0] ?? 0] : ex.above ? ui.voiceNames[0] : ui.voiceNames[2] }));

function markBox(ex, m, line, data) {
  const { title, why: reason } = textOfMark(m, { ex, line, voiceNames: voiceName(ex) });
  const rule = data && ruleLink(m.id, data);
  return el('div', 'mark mistake', el('strong', '', title), el('p', '', reason, rule && ' ', rule ?? ''));
}

const card = (...children) => el('section', 'card quiz-panel', ...children);
const verdict = (right, wrong) => el('p', '', el('strong', right ? 'good' : 'bad', right ? ui.reviewRight : wrong));
const heading = (text) => el('h2', '', text, el('span', 'soft count', t('reviewNumber', { number: number + 1, count: questions.length })));
const choiceButtons = (ids, label, right, choose) => ids.map((id) => {
  const button = el('button', !answered ? '' : right.includes(id) ? 'right' : id === answered.given ? 'missed' : '', label(id));
  button.disabled = Boolean(answered);
  button.onclick = () => choose(id);
  return button;
});

function answer(given, right) {
  answered = { given, right };
  keep(right);
  draw();
}

function nextButton() {
  const last = number === questions.length - 1;
  const button = el('button', 'main', last ? ui.reviewEnd : ui.reviewNext);
  button.onclick = () => {
    number++;
    answered = picked = null;
    draw();
    const next = questions[number]?.question;
    if (next?.quiz?.byEar) example.play();
  };
  return button;
}

// Each kind of question gives: what stands above the panel, and what stands in it.
const PARTS = {
  find({ drill, data, picture, bar }) {
    const ex = drill.ex;
    const shown = answered ? marked(picture, drill, bar) : picture;
    example = makeExample({ ...shown, labels: false, onPick: (moment) => { if (!answered) { picked = moment.bar; draw(true); } } });
    const confirm = el('button', 'main', t('reviewFindConfirm', { bar: picked === null ? '' : numberOfBar(ex, picked) }));
    confirm.onclick = () => {
      const place = placeInBar(drill, picked);
      if (place >= 0) guessBar(drill, place);
      answer(picked, Boolean(drill.asking));
    };
    if (!answered) return [heading(ui.reviewFind), picked === null ? '' : confirm];
    const barAt = (i) => (drill.slots ? drill.slots[i]?.bar : i);
    const there = answered.right ? answered.given : bar;
    const here = drill.mistakes.filter((m) => [m.bar, m.from, m.to].some((i) => i != null && barAt(i) === there));
    return [heading(ui.reviewFind), verdict(answered.right, t('reviewWrongBar', { bar: numberOfBar(ex, bar) })),
      ...here.map((m) => markBox(ex, m, lineName(ex, m), data)), nextButton()];
  },
  rule({ drill, data, picture, choices, bar }) {
    const ex = drill.ex;
    example = makeExample({ ...picture, labels: false });
    // Any reason that is true in the bar counts.
    const choose = (id) => answer(id, guessReason(drill, id));
    const asked = drill.asking ?? drill.found[0];
    const right = answered ? (answered.right ? [answered.given] : [asked.id]) : [];
    return [heading(t('reviewRule', { bar: numberOfBar(ex, bar) })), el('div', 'reasons', ...choiceButtons(choices, (id) => words.reasons[id], right, choose)),
      ...(answered ? [verdict(answered.right, ui.reviewWrongRule), markBox(ex, asked, lineName(ex, asked), data), nextButton()] : [])];
  },
  note({ ex, picture, full, bar, place, several, right, choices, wrong }) {
    example = makeExample({ ...(answered ? full : picture), labels: false });
    const choose = (name) => answer(name, name === right);
    const text = several ? t('reviewNoteNth', { bar: numberOfBar(ex, bar), place }) : t('reviewNote', { bar: numberOfBar(ex, bar) });
    const given = answered?.given;
    return [heading(text), el('div', 'reasons', ...choiceButtons(choices, (name) => pretty(note(name)), [right], choose)),
      ...(answered ? [
        verdict(answered.right, t('reviewWrongNote', { note: pretty(note(given)), right: pretty(note(right)) })),
        ...[...new Map((wrong[given] ?? []).map((m) => [m.id, m])).values()].map((m) => markBox(ex, m, t('lineYours'))),
        nextButton(),
      ] : [])];
  },
  ear({ quiz, answers: choices, question }) {
    const names = (notes) => notes.map((n) => n.name);
    example = makeExample({ ...(question.excerpt ?? { notes: names(question.upper), cantus: names(question.lower) }), labels: Boolean(answered) });
    const choose = (id) => answer(id, id === question.answer);
    const text = lessons.quiz;
    return [heading(text.ask[quiz.quiz]), el('div', 'reasons', ...choiceButtons(choices, (id) => text.answers[id], answered ? [question.answer] : [], choose)),
      ...(answered ? [
        el('p', '', el('strong', answered.right ? 'good' : 'bad', answered.right ? text.right : fill(text.wrong, { answer: text.answers[question.answer].toLowerCase() })), ' ',
          question.excerpt ? whyHeard(quiz, question) : why(quiz, question)),
        nextButton(),
      ] : [])];
  },
};

// ------------------------------------------------------------ the end of a round

// An idea in words, and where it is explained.
function ideaOf({ card, question }) {
  if (card.type === 'mistake') return { name: words.reasons[card.mark], at: ruleLink(card.mark, question.data) };
  const subject = card.sources[0].subject;
  const rules = subject.steps.find((s) => s.id === 'examples')?.items.at(-1);
  const at = rules && link(addressOf(rules), 'rule-link', ui.seeRule);
  return { name: card.type === 'ear' ? lessons.quiz.titles[card.quiz] : t('reviewIdeaNote', { subject: subject.title }), at };
}

function summary() {
  const list = (title, entries, withLink) => {
    const ideas = new Map(entries.map(ideaOf).map((idea) => [idea.name, idea]));
    return ideas.size ? [el('h3', '', title), el('ul', '', ...[...ideas.values()].map(({ name, at }) => el('li', '', name, ...(withLink && at ? [' · ', at] : []))))] : [];
  };
  const missed = answers.filter((a) => !a.right);
  const ids = new Set(missed.map((a) => ideaOf(a).name));
  const again = el('button', 'main', ui.reviewAgain);
  again.onclick = newRound;
  return card(el('h2', 'good', ui.reviewDone),
    ...list(ui.reviewShaky, missed, true),
    ...list(ui.reviewSolid, answers.filter((a) => a.right && !ids.has(ideaOf(a).name)), false),
    el('div', 'onward', again, link('./', 'button', ui.reviewBack)));
}

// same: the score stays, only the panel below it changes.
function draw(same = false) {
  if (!same) stopPlaying();
  if (!questions.length) { $('#quiz').replaceChildren(card(el('p', '', ui.reviewNothing), link('./', 'button', ui.reviewBack))); return; }
  if (number >= questions.length) { $('#quiz').replaceChildren(summary()); return; }
  const { question } = questions[number];
  const before = example;
  const panel = PARTS[question.form](question);
  if (same) { // clicking in the score must not draw it anew: the mark and the sound stay
    example = before;
    $('#quiz .quiz-panel:last-child').replaceWith(card(...panel));
    return;
  }
  const listening = question.quiz?.byEar && !answered;
  const listen = el('button', 'main listen', '▶ ' + lessons.quiz.listen);
  const current = example;
  listen.onclick = () => current.play();
  example.node.hidden = listening;
  if (listening) example.controls.hidden = false;
  $('#quiz').replaceChildren(listening ? el('section', 'card quiz-panel listening', listen, example.controls) : '', example.node, card(...panel));
  if (!listening) example.draw();
  // A long line scrolls. The bar that the question or the answer is about is brought into view.
  const about = question.form !== 'ear' && (answered || question.form !== 'find') ? question.bar : null;
  if (about !== null) example.score.reveal(about);
  if (answered) $('#quiz .quiz-panel > button.main:not(.listen)')?.scrollIntoView({ block: 'nearest' });
}

document.body.classList.add('review');
await startPage(ui, () => example && !example.node.hidden && example.node.isConnected && example.draw());
$('#title').textContent = ui.review;
$('#mode-help').textContent = ui.reviewIntro;
if (!trying && finished.length < REVIEW_NEEDS) $('#quiz').replaceChildren(card(el('p', '', t('reviewNotYet', { count: finished.length })), link('./', 'button', ui.reviewBack)));
else newRound();

document.addEventListener('keydown', (e) => {
  if ($('#dialog').open || e.target.matches('button, a, summary, .example-score')) return;
  const choice = $$('#quiz .reasons button')[Number(e.key) - 1];
  if (e.key === ' ' && example) { e.preventDefault(); example.play(); }
  else if (e.key === 'Enter') $('#quiz .quiz-panel > button.main:not(.listen)')?.click();
  else if (choice && !choice.disabled) choice.click();
});
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => example?.node.isConnected && !example.node.hidden && example.draw(), 100); });
