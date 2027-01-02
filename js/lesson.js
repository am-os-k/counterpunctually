// A page to read: the ideas with a few questions, a set of rules with examples, or the list for further practice.

import { readPiece, stillSounds, beginsAt } from './pieces.js';
import { $, store, el, link, addressOf, loadHtml, markPassed, openDialog, startPage } from './page.js';
import { ui, lessons, mine, path, openItem, titleOfPage, stepOf, isDone, titleOf, onward, studiesOf, linesAgainst, byId, noCloseText, sourceOfAnswer, chosenPath, wantsReal, setRealMusic, t } from './content.js';
import { drawPath } from './path.js';
import { makeExample } from './example.js';
import { chantCard } from './chant.js';
import { pieceSpeed } from './tempo.js';
import { stopPlaying } from './player.js';
import { allFound, flash, remembered, tick } from './finished.js';
import { addMelody, noClose, removeMelody } from './mine.js';
import { composeSections } from './compose.js';
import { dissonancesIn } from './find.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const page = await openItem((e) => e.reading, path[0]);
const step = stepOf(page);
const examples = [];
const kept = []; // the scores that have several questions

function exampleCard(data) {
  const example = makeExample({ ...data, side: data.good === undefined ? null : el('strong', data.good ? 'good' : 'bad', data.good ? ui.soundsRight : ui.soundsWrong) });
  example.node.append(el('p', 'say', data.say));
  if (data.from) example.node.append(el('p', 'from', data.from.replace(/(pp?\.|bars) /g, '$1\u00a0').replaceAll('–', '\u2060–\u2060'))); // where the notes come from. "bars 1–2" stays on one line
  examples.push(example);
  return example.node;
}

function ruleSection(rule) {
  const section = el('section', 'rule', el('h2', '', rule.rule), el('p', '', rule.text), ...rule.examples.map(exampleCard),
    rule.ear ? el('p', 'soft', rule.ear) : null);
  section.id = rule.id;
  return section;
}

// The names of the rules on another page, each with a link to it.
const listSection = (e) => el('section', '', el('h2', '', e.title), el('ul', '', ...e.rules.map((rule) => el('li', '', link(`${addressOf(e)}#${rule.id}`, '', rule.rule)))));

const lineButton = ({ e, by }) => link(addressOf(e), 'button',
  t(e.firmus ? e.firmus + 'Melody' : e.position === 'above' ? 'lineAbove' : 'lineBelow'), by ? el('span', 'soft', ' · ' + by) : null, isDone(e) ? el('span', 'good', ' ✓') : null);

// The melodies that you wrote yourself, in the first subject.
function ownSection() {
  const section = el('section', 'rule', el('h2', '', ui.mineHeading), ...(mine.length ? [el('p', '', ui.mineAbout), ...mine.map(ownCard)]
    : [el('p', '', ui.mineNone, ' ', link(addressOf(byId('own-1')), '', ui.mineWrite))]));
  section.id = 'own-melodies';
  return section;
}
function ownCard(data) {
  const example = makeExample({ notes: data.notes });
  const lines = linesAgainst(data, page.write), clash = noClose(lines[0].e); // the same on every side
  const remove = el('button', 'quiet', ui.mineRemove), back = el('button', '', ui.mineBack);
  const gone = el('p', 'soft', ui.mineRemoved, ' ', back);
  gone.hidden = true;
  const show = (there) => { example.node.hidden = !there; gone.hidden = there; };
  remove.onclick = () => { stopPlaying(); removeMelody(data); show(false); back.focus(); };
  back.onclick = () => { addMelody(data.notes); show(true); example.draw(); remove.focus(); };
  example.node.append(
    el('p', 'say write', el('strong', '', ui.modeNames[data.final]), ...(clash ? [] : lines.map(lineButton)), remove),
    clash ? el('p', 'say', noCloseText(clash)) : '');
  examples.push(example);
  return el('div', '', example.node, gone);
}

// Melodies to study by yourself: whose they are, and something to listen for.
function studySection({ title, text, items }) {
  return el('section', 'rule', el('h2', '', title), el('p', '', text), ...items.map((data) => {
    const example = makeExample(data);
    example.node.append(page.write
      ? el('p', 'say write', el('strong', '', data.name), ...linesAgainst(data, page.write).map(lineButton))
      : el('p', 'say', el('strong', '', data.name + '. '), data.say ?? ''));
    examples.push(example);
    return example.node;
  }));
}

// Lines full of mistakes, to listen to before you go looking for them.
function faultySection(id) {
  const e = byId(id);
  const { line, right, rhythm, start, struck } = e;
  const example = makeExample({ notes: line, cantus: right.cantus, below: right.position === 'below', signature: right.signature, rhythm, start, struck, labels: false });
  example.node.append(el('p', 'say write', link(addressOf(e), 'button', t('findMistakes', { count: e.list.length }), isDone(e) ? el('span', 'good', ' ✓') : null)));
  examples.push(example);
  return el('section', 'rule', el('h2', '', t(right.position === 'below' ? 'belowMelody' : 'aboveMelody')), example.node);
}

const further = ({ text, link: label, url }) => el('p', '', text, ' ', link(url, '', label));

const table = ({ head, rows }) => el('table', '', el('thead', '', el('tr', '', ...head.map((c) => el('th', '', c)))),
  el('tbody', '', ...rows.map((row) => el('tr', '', ...row.map((c) => el('td', '', c))))));

// Questions that you answer in the score above. With several for one score you see one at a time, under "Question 1 of 3" with
// an arrow to each side. The colours in the score are those of the question in view, and come back with it.
// same(answer, tapped, question): does a tap there mean that answer too?
// card: the one with the score. finished() says whether that was the last question of the page.
function askInScore({ questions, after, of }, card, mark, finished, clear, same, begins, hear) {
  const ticks = questions.map((question) => remembered(page.id, question, of));
  const states = questions.map((question) => ({ wanted: new Set(question.all ?? question.any), found: [], clash: null, done: false }));
  let number = 0, said, over = false; // clash: found, but not yet followed to its step down
  const many = questions.length > 1;
  const count = el('span', 'soft'), now = el('div', ''), on = el('button', '', ui.nextQuestion);
  const arrow = (text, label, by) => {
    const button = el('button', '', text);
    button.setAttribute('aria-label', label);
    button.onclick = () => go(number + by);
    return button;
  };
  const back = arrow('‹', ui.previousQuestion, -1), ahead = arrow('›', ui.nextQuestion, 1);
  count.setAttribute('aria-live', 'polite');
  const node = el('div', 'asked', many ? el('div', 'question-steps', back, count, ahead) : '', now);
  // The first one that still waits for its answer, looking on from here.
  const open = () => states.map((_, i) => (number + 1 + i) % states.length).find((i) => !states[i].done);
  on.onclick = () => {
    go(open());
    node.scrollIntoView({ block: 'nearest' });
  };
  // The colours that belong to where this question stands.
  function colours() {
    const question = questions[number], { found, clash, done } = states[number];
    if (done) mark(question.all ?? question.any, true, question);
    else if (found.length || clash) mark([...found], false, question, clash);
  }
  function go(to) {
    number = to;
    clear();
    show();
    colours();
  }
  function show() {
    const question = questions[number], state = states[number];
    said = el('p', '');
    said.setAttribute('aria-live', 'polite');
    // One tick at a time: the line under the question has its own.
    const line = state.done && state.own ? allFound(question.all?.length) : '';
    const box = el('div', 'question', el('h3', '', question.ask, !line && ticks[number].get() ? tick() : ''), said);
    now.replaceChildren(box);
    const thin = question.hear && hear && (state.done || !question.hear.after) && el('button', 'hear', `▶ ${question.hear.say}`);
    if (thin) { thin.onclick = () => hear(question.hear); box.append(thin); }
    count.textContent = t('questionOf', { number: number + 1, count: questions.length });
    back.disabled = !number;
    ahead.disabled = number === questions.length - 1;
    if (!state.done) {
      if (state.found.length) said.append(el('span', 'good', t('foundSome', { found: state.found.length, all: question.all.length })));
      else if (state.clash) said.append(el('span', 'good', ui.foundClash));
      const reveal = el('button', 'quiet', ui.showAnswer);
      reveal.onclick = () => answered(false);
      box.append(reveal);
      return;
    }
    said.append(line, question.why);
    if (question.chains) box.append(el('ul', '', ...question.all.map((place) => el('li', '', question.chains[place].say))));
    if (open() !== undefined) box.append(on);
  }
  // own: you found it yourself, and didn't ask to be shown.
  function answered(own) {
    Object.assign(states[number], { done: true, clash: null, own });
    if (own) ticks[number].set();
    show();
    colours();
    if (own && questions[number].all?.length > 1) flash(card);
    if (open() !== undefined) return on.focus({ preventScroll: true });
    if (over) return;
    over = true;
    if (after) node.append(el('p', '', after));
    if (finished()) node.append(pageDone());
  }
  // voice: whose staff was clicked. A click from the keyboard has none.
  function pick(place, voice) {
    const question = questions[number], state = states[number];
    if (state.done) return;
    const { all, any, chains, entering, copy } = question, { wanted, found } = state;
    // A clash that is there too, but isn't the kind that is asked for.
    if (question.also?.[place] && (!voice || voice === question.also[place])) return said.replaceChildren(el('span', 'soft', ui.alsoClash));
    // The answer that was tapped, or else the latest one whose notes still sound there.
    const expected = state.clash ? [chains[state.clash].to] : all ?? any;
    const time = (p) => p.split('+').reduce((sum, part) => sum + Number(part), 0);
    if (same && !expected.includes(place)) place = expected.filter((p) => same(p, place, question)).sort((a, b) => time(a) - time(b)).at(-1) ?? place;
    // Where the question asks for one note of those that sound at a moment, another one is not the answer.
    const other = () => entering && voice && ![entering[place]].flat().includes(voice) && el('span', 'bad', copy || begins?.(place, voice) ? ui.notThatNote : ui.oldNote);
    // A note in the middle of a copied melody, where the first and the last one are asked for.
    if (copy && voice === copy.by && !expected.includes(place) && time(place) > time(all[0]) && time(place) < time(all[1])) return said.replaceChildren(el('span', 'soft', ui.insideCopy));
    if (state.clash) {
      // A held dissonance is found in two clicks: where it clashes, and where the held note goes.
      if (place !== chains[state.clash].to) return said.replaceChildren(el('span', 'bad', ui.notTheStep));
      place = state.clash;
      state.clash = null;
    } else if (chains && wanted.has(place)) {
      if (other()) return said.replaceChildren(other());
      state.clash = place;
      colours();
      return said.replaceChildren(el('span', 'good', ui.foundClash));
    }
    else if (expected.includes(place) && other()) return said.replaceChildren(other());
    if (found.includes(place)) return said.replaceChildren(el('span', 'soft', ui.foundAlready));
    if (!wanted.has(place)) return said.replaceChildren(el('span', 'bad', ui.notThatNote));
    wanted.delete(place);
    if (all && wanted.size) {
      found.push(place);
      colours();
      return said.replaceChildren(el('span', 'good', t('foundSome', { found: found.length, all: all.length })), chains ? ' ' + chains[place].say : '');
    }
    answered(true);
  }
  show();
  return { node, pick, several: many };
}

// Under the last question of the page: that you are done, and the way on.
function pageDone() {
  const more = page.closing && el('button', 'quiet', `${page.closing.title} ↓`);
  if (more) more.onclick = () => $('#closing').scrollIntoView();
  return el('div', 'onward page-done', el('p', '', el('strong', 'good', '✓ ' + ui.pageDone)), ...onward(page, 'button main'), more ?? '');
}

// A score with its questions. With several, a phone keeps the score in view, and held sideways has them beside it.
function withQuestions(above, example, asked) {
  if (asked.several) kept.push(example);
  return el('div', asked.several ? 'passage several' : 'passage', above, example.node, asked.node);
}

const sourcesOf = () => (page.sources ? el('details', '', el('summary', '', ui.sources), ...page.sources.map((text) => el('p', 'soft', ...[text].flat().map((part) => (part.url ? link(part.url, '', part.link) : part))))) : '');
const aboutPiece = ({ title, translation, about, from }) => [el('h2', '', title), from ? el('p', 'from', from) : el('p', '', translation ? el('em', '', translation) : '', translation ? ' ' : '', about)];
const closingBox = () => Object.assign(el('div', ''), { id: 'closing' });
const closingText = () => (page.closing ? [el('h2', '', page.closing.title), ...page.closing.text.map((text) => el('p', '', text))] : []);

// Chants to hear, with questions. What they have in common and what not comes when all are answered.
function chantSections() {
  let open = page.chants.length;
  const cards = [];
  const sections = page.chants.map((chant) => {
    const card = chantCard(chant, (place) => asked.pick(place), pieceSpeed(page.id, chant));
    examples.push(card);
    cards.push(card);
    const asked = askInScore({ ...chant, of: chant.title }, card.node, (places) => card.mark(places, 'found'), () => !--open && close(), () => card.clear());
    return el('section', 'rule', ...aboutPiece(chant), withQuestions('', card, asked));
  });

  const closing = closingBox();
  function close() {
    // Where a note is sung twice in a row.
    for (const card of cards) card.mark(card.notes.flatMap((n, i) => (n.midi === card.notes[i - 1]?.midi ? [i - 1, i] : [])), 'repeat');
    closing.replaceChildren(...closingText());
    finish();
    return true;
  }
  return [el('p', 'soft', ui.chantHelp), ...sections, closing, sourcesOf()];
}

// Whole pieces to hear, "duets" for two voices and "pieces" for more, and a few bars of each to look at closely, with a question. The answers are moments:
// "29" is the beginning of bar 29, and "7.5" the middle of bar 7. The third half note
// of a bar in triple time is "7+1". The intervals appear with the answer.
// turns: the bars where a voice changes its clef, as in js/example.js. colour: a melody that comes back, { first: ["1.0625-1.5"] }. In a question it
// is coloured there with the answer, and in a work everywhere, once all its questions are answered.
// copy: in a question about imitation, which voice (by) repeats the melody of which other one (of, which begins it at from). Then "all" has the first
// and the last note of the copy. except: how many of its notes are changed. goesOn: the copying itself goes on after the last note that is asked for.
// hear: a button that plays the passage with one voice (voice) thinned out to the notes at these places (places). say: what is on it.
// after: only once the question is answered, when it would give the answer away.
// voices: in a question, the ones that it is about, as a list, or as one for each place: { "7.5": ["first"] }.
// A piece that starts with an upbeat counts its bars from the one after it.
function upbeat(work) {
  if (typeof work.voices.first !== 'string') return 0;
  const [start, second, third] = readPiece(work.voices).measures;
  return second - start < third - second ? 1 : 0;
}

function pieceSections(works, help) {
  let open = works.reduce((sum, work) => sum + work.passages.length, 0);
  const closing = closingBox();
  const passage = (work, whole, done, { bars: [from, to], ...questions }) => {
    const cut = (voice) => voice.split(' | ').slice(from - 1, to).join(' | ');
    const voicesHere = Object.fromEntries(Object.entries(work.voices).map(([name, voice]) => [name, cut(voice)]));
    const piece = readPiece(voicesHere);
    const example = makeExample({
      voices: voicesHere, leads: work.leads, signature: work.signature,
      part: true, excerpt: true, labels: false, asked: true, pickVoices: Array.isArray(work.pickVoices) ? work.pickVoices : work.pickVoices && ui.satb, clefs: whole.clefs, turns: work.turns, firstBar: from, uncounted: upbeat(work), speed: work.exercise ? undefined : pieceSpeed(page.id, work),
      onPick: ({ bar, at, voice }) => asked.pick(at < 1 ? String(from + bar + at) : `${from + bar}+${at}`, voice),
    });
    examples.push(example);
    const momentOf = (place) => {
      const [bar, late] = place.split('+').map(Number);
      return { bar: Math.floor(bar) - from, at: late ?? bar % 1 };
    };
    const asked = askInScore({ ...questions, of: voicesHere }, example.node, (places, all, { voices, colour, chains, entering }, clash) => {
      if (chains) {
        // Each is shown from its preparation to its step down, and one that is half found up to the clash.
        const shown = [...places.flatMap((place) => [chains[place].from, place, chains[place].to].map((at) => [at, chains[place].voices])),
          ...(clash ? [chains[clash].from, clash].map((at) => [at, chains[clash].voices]) : [])];
        // Where it clashes, only the note that comes in is marked as new.
        return example.answer(shown.map(([at]) => momentOf(at)), shown.map(([, about]) => about), true, shown.map(([at]) => entering?.[at]));
      }
      example.answer(places.map(momentOf), places.map((place) => (Array.isArray(voices) ? voices : voices?.[place])), !all, places.map((place) => entering?.[place]));
      if (all && colour) example.colour(colour);
    }, () => {
      done();
      if (--open) return false;
      closing.replaceChildren(...closingText());
      finish();
      return true;
    }, () => example.clear(), (answer, tapped, { voices, chains }) => {
      // A tap on a note that still sounds counts for the moment where it began to matter.
      const about = chains?.[answer]?.voices ?? (Array.isArray(voices) ? voices : voices?.[answer]) ?? (piece.names.length === 2 ? piece.names : null);
      return Boolean(about) && stillSounds(piece, momentOf(answer), momentOf(tapped), about);
    }, (place, voice) => beginsAt(piece, momentOf(place), voice), ({ voice, places }) => example.play(undefined, { voice, moments: places.map(momentOf) }));
    return withQuestions(work.one ? '' : el('p', 'soft', t('barsFrom', { from: Math.max(1, from - upbeat(work)), to: to - upbeat(work) })), example, asked);
  };
  const sections = works.map((work) => {
    // one: a piece so short that the passage is all of it. Then it is shown once.
    const whole = work.one ? {} : makeExample({ speed: pieceSpeed(page.id, work), voices: work.voices, leads: work.leads, signature: work.signature, turns: work.turns, part: true, labels: false, pickVoices: Array.isArray(work.pickVoices) ? work.pickVoices : work.pickVoices && ui.satb });
    if (!work.one) examples.push(whole);
    let left = work.passages.length;
    const done = () => { if (!--left && work.colour) whole.colour(work.colour); };
    return el('section', 'rule', ...aboutPiece(work), work.words ? el('p', 'soft', work.words) : '', whole.node ?? '', ...work.passages.map((p) => passage(work, whole, done, p)));
  });
  return [el('p', 'soft', help), ...sections, closing, sourcesOf()];
}

// Whole lines by the old teachers, to find every dissonance in. Each is a short piece with one question.
const findSections = () => pieceSections(page.find.map(({ exercise, ask, why }) => {
  const e = byId(exercise), { bars, all, entering, ...music } = dissonancesIn(e);
  return { exercise, title: titleOf({ ...e, answerBy: undefined }), from: sourceOfAnswer(e), ...music, one: true, passages: [{ bars: [1, bars], questions: [{ ask, all, entering, why }] }] };
}), ui.findHelp);

// One question: wrong answers can be tried again, and the right one brings the explanation.
function questionCard({ ask, answers, right, why }, onRight) {
  const said = el('p', '');
  const buttons = answers.map((text, i) => {
    const button = el('button', '', text);
    button.onclick = () => {
      if (i !== right) {
        button.disabled = true;
        button.classList.add('missed');
        said.replaceChildren(el('span', 'bad', ui.tryAgain));
        return;
      }
      buttons.forEach((b) => (b.disabled = true));
      button.classList.add('right');
      said.replaceChildren(el('strong', 'good', ui.right + ' '), why);
      onRight();
    };
    return button;
  });
  const node = el('div', 'question', el('h3', '', ask), el('div', 'answers', ...buttons), said);
  node.setAttribute('aria-live', 'polite');
  return node;
}

function questions() {
  let open = page.questions.length;
  // For who would rather go on: the page counts as read.
  const skip = el('button', 'quiet skip', ui.skipQuestions);
  skip.onclick = () => {
    finish();
    const on = $('#lesson .onward a.main') ?? $('#lesson .onward a');
    if (on) location.assign(on.href);
  };
  return el('section', 'card questions', el('div', 'questions-head', el('h2', '', ui.checkYourself), skip), el('p', 'soft', ui.checkYourselfHelp),
    ...page.questions.map((q) => questionCard(q, () => {
      open--;
      if (!open) finish();
    })));
}

function finish() {
  markPassed(page.id);
  drawPath(page);
}

const groups = () => step.groups.map((group) => el('section', 'card part', el('h2', '', group.title),
  el('div', 'exercise-buttons', ...(group.page ? [group.page] : group.items).map((e, i) => link(addressOf(e), 'button', el('span', 'soft', `${i + 1} `),
    e.changes ? '' : titleOf(e), isDone(e) ? el('span', 'good', ' ✓') : null)))));

// A score that stays in view while you read leaves room for the reading: its staves get smaller if need be. The height of the
// page is the one that doesn't change when a phone's browser hides its bars.
function hold() {
  document.body.style.setProperty('--header', `${$('header').offsetHeight}px`);
  const height = document.documentElement.clientHeight, sideways = innerWidth > 500 && height <= 500;
  for (const example of kept) {
    example.limit?.(Math.round(sideways ? height - 100 : height * 0.5));
    example.node.classList.toggle('held', example.node.offsetHeight < height * 0.95); // a long chant scrolls with the page
  }
}
const drawAll = () => {
  examples.forEach((example) => example.draw());
  hold();
};
await startPage(ui, drawAll);
document.title = titleOfPage(page);
const text = page.html ? await loadHtml(page.html) : null;
// In the text of the ideas, <div data-example="tritone/1"> is the first example of that idea, and <a data-page="cantus-leaps"> a link.
text?.querySelectorAll('[data-example]').forEach((place) => {
  const [id, number] = place.dataset.example.split('/');
  place.replaceWith(exampleCard(page.ideas.find((idea) => idea.id === id).examples[number - 1]));
});
text?.querySelectorAll('[data-page]').forEach((a) => (a.href = addressOf(byId(a.dataset.page))));
// Where rules follow from an idea, the page leads back to it.
const reasons = page.rules && step.subject.steps[0].all.find((e) => e.ideas);
const next = el('div', 'onward', ...onward(page, page.compose ? 'button' : undefined)); // there the main button begins a piece
// A page with examples counts as read when you go on from it. The ideas count when you have answered the questions.
if (page.rules || page.list || page.studies || page.faulty || page.chants || page.duets || page.pieces || chosenPath() === 'read') next.querySelector('a')?.addEventListener('click', () => markPassed(page.id));
$('#lesson').replaceChildren(
  el('h1', '', page.title), page.intro ? el('p', 'lead', page.intro) : '',
  reasons ? el('p', '', link(`${addressOf(reasons)}#${page.id}`, '', ui.whyThese)) : '',
  step.subject.unfinished ? el('p', 'soft', ui.firstVersion) : '',
  step.subject.branch && step.id === 'ideas' ? el('p', 'soft', lessons.branches[step.subject.branch].about) : '',
  ...(text ? text.childNodes : []),
  page.table ? table(page.table) : '',
  ...(page.rules ?? []).map(ruleSection),
  ...(page.list ? step.all.filter((e) => e.rules).map(listSection) : []),
  ...(page.compose ? composeSections(page, examples) : []),
  page.write ? ownSection() : '',
  ...studiesOf(page).map(studySection),
  ...(page.faulty ?? []).map(faultySection),
  page.further ? further(page.further) : '',
  ...(page.chants ? chantSections() : []),
  ...(page.duets ? pieceSections(page.duets, ui.duetHelp) : []),
  ...(page.pieces ? pieceSections(page.pieces, ui.pieceHelp) : []),
  ...(page.find ? findSections() : []),
  ...(page.questions ? [questions()] : []),
  ...(page.groups ? groups() : []),
  next,
);
drawPath(page);
drawAll();
if (location.hash) $(location.hash)?.scrollIntoView();
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(drawAll, 100); });

// Off the full path, real music is yours to take or leave: asked at the first piece, and each page can be skipped.
if (step.id === 'real' && chosenPath() !== 'full' && wantsReal() !== false) {
  // On to what comes next. Where the section offers more at its end, you get to see that first.
  const moveOn = () => {
    const parts = onward(page, 'button main');
    if (parts.some((part) => part.classList.contains('pass-about'))) openDialog(el('div', 'onward', ...parts));
    else {
      const on = parts.find((part) => part.tagName === 'A');
      if (on) location.assign(on.href);
    }
  };
  const skip = el('button', 'quiet skip', ui.skipPage);
  skip.onclick = () => {
    store.set('skipped.' + page.id, true);
    moveOn();
  };
  $('#lesson h1').after(el('p', 'skip-page', skip));
  if (wantsReal() === null) {
    const yes = el('button', 'main', ui.realYes), no = el('button', '', ui.realNo);
    yes.onclick = () => { setRealMusic(true); $('#dialog').close(); };
    no.onclick = () => {
      setRealMusic(false);
      const go = el('button', 'main', ui.realGoOn);
      go.onclick = moveOn;
      openDialog(el('p', '', ui.realLeftOut), go);
    };
    openDialog(el('h2', '', ui.realQuestion), el('p', '', chosenPath() === 'read' ? ui.realWhatRead : ui.realWhat), el('div', 'onward', yes, no));
  }
}
