// A page to read: the ideas with a few questions, a set of rules with examples, or the list for further practice.

import { readPiece, stillSounds } from './pieces.js';
import { $, el, link, addressOf, loadHtml, markPassed, startPage } from './page.js';
import { ui, lessons, mine, path, openItem, titleOfPage, stepOf, isDone, titleOf, onward, studiesOf, linesAgainst, byId, noCloseText, t } from './content.js';
import { drawPath } from './path.js';
import { makeExample } from './example.js';
import { chantCard } from './chant.js';
import { stopPlaying } from './player.js';
import { addMelody, noClose, removeMelody } from './mine.js';
import { composeSections } from './compose.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const page = await openItem((e) => e.reading, path[0]);
const step = stepOf(page);
const examples = [];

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

// Questions that you answer in the score above. With several for one score, they come one at a time: "Next question" takes the
// colours away and puts the next one in the same place. What you have answered stays below it, and at the end all stand in order.
// same(answer, tapped, question): does a tap there mean that answer too?
function askInScore({ questions, after }, mark, finished, clear, same) {
  let number = 0, wanted = null, found, said, clash = null; // clash: found, but not yet followed to its step down
  const now = el('div', ''), before = el('div', ''), node = el('div', '', now, before);
  const show = el('button', 'quiet', ui.showAnswer), on = el('button', '');
  show.onclick = () => answered();
  on.onclick = () => {
    clear();
    on.remove();
    before.append(now.firstChild);
    number++;
    next();
  };
  function next() {
    const question = questions[number];
    if (!question) {
      now.replaceWith(...before.childNodes);
      node.append(after ? el('p', '', after) : '');
      before.remove();
      return finished();
    }
    wanted = new Set(question.all ?? question.any);
    found = [];
    clash = null;
    said = el('p', '');
    said.setAttribute('aria-live', 'polite');
    now.append(el('div', 'question', el('h3', '', question.ask), said, show));
    now.scrollIntoView({ block: 'nearest' });
  }
  function answered() {
    const question = questions[number];
    mark(question.all ?? question.any, true, question);
    wanted = null;
    clash = null;
    said.replaceChildren(question.why);
    if (question.chains) said.after(el('ul', '', ...question.all.map((place) => el('li', '', question.chains[place].say))));
    show.remove();
    if (questions.length > 1) {
      on.textContent = number < questions.length - 1 ? ui.nextQuestion : ui.nextItem;
      now.firstChild.append(on);
      on.focus({ preventScroll: true });
    } else {
      if (after) node.append(el('p', '', after));
      finished();
    }
  }
  // voice: whose staff was clicked. A click from the keyboard has none.
  function pick(place, voice) {
    if (!wanted) return;
    const { all, any, chains, entering } = questions[number];
    // The answer that was tapped, or else the latest one whose notes still sound there.
    const expected = clash ? [chains[clash].to] : all ?? any;
    const time = (p) => p.split('+').reduce((sum, part) => sum + Number(part), 0);
    if (same && !expected.includes(place)) place = expected.filter((p) => same(p, place, questions[number])).sort((a, b) => time(a) - time(b)).at(-1) ?? place;
    if (clash) {
      // A held dissonance is found in two clicks: where it clashes, and where the held note goes.
      if (place !== chains[clash].to) return said.replaceChildren(el('span', 'bad', ui.notTheStep));
      place = clash;
      clash = null;
    } else if (chains && wanted.has(place)) {
      clash = place;
      mark([...found], false, questions[number], clash);
      return said.replaceChildren(el('span', 'good', ui.foundClash));
    }
    // Where the question asks for the note that comes in, the one that was already there is not it.
    if (entering && voice && expected.includes(place) && voice !== entering[place]) return said.replaceChildren(el('span', 'bad', ui.oldNote));
    if (found.includes(place)) return said.replaceChildren(el('span', 'soft', ui.foundAlready));
    if (!wanted.has(place)) return said.replaceChildren(el('span', 'bad', ui.notThatNote));
    wanted.delete(place);
    if (all && wanted.size) {
      found.push(place);
      mark([...found], false, questions[number]);
      return said.replaceChildren(el('span', 'good', t('foundSome', { found: found.length, all: all.length })), chains ? ' ' + chains[place].say : '');
    }
    answered();
  }
  next();
  return { node, pick };
}

const sourcesOf = () => el('details', '', el('summary', '', ui.sources), ...page.sources.map((text) => el('p', 'soft', ...[text].flat().map((part) => (part.url ? link(part.url, '', part.link) : part)))));
const aboutPiece = ({ title, translation, about }) => [el('h2', '', title), el('p', '', translation ? el('em', '', translation) : '', translation ? ' ' : '', about)];
const closingText = () => [el('h2', '', page.closing.title), ...page.closing.text.map((text) => el('p', '', text))];

// Chants to hear, with questions. What they have in common and what not comes when all are answered.
function chantSections() {
  let open = page.chants.length;
  const cards = [];
  const sections = page.chants.map((chant) => {
    const card = chantCard(chant, (place) => asked.pick(place));
    examples.push(card);
    cards.push(card);
    const asked = askInScore(chant, (places) => card.mark(places, 'found'), () => { if (!--open) close(); }, () => card.clear());
    return el('section', 'rule', ...aboutPiece(chant), card.node, asked.node);
  });

  const closing = el('div', '');
  function close() {
    // Where a note is sung twice in a row.
    for (const card of cards) card.mark(card.notes.flatMap((n, i) => (n.midi === card.notes[i - 1]?.midi ? [i - 1, i] : [])), 'repeat');
    closing.replaceChildren(...closingText());
    finish();
  }
  return [el('p', 'soft', ui.chantHelp), ...sections, closing, sourcesOf()];
}

// Whole pieces to hear, "duets" for two voices and "pieces" for more, and a few bars of each to look at closely, with a question. The answers are moments:
// "29" is the beginning of bar 29, and "7.5" the middle of bar 7. The third half note
// of a bar in triple time is "7+1". The intervals appear with the answer.
// turns: the bars where a voice changes its clef, as in js/example.js. colour: a melody that comes back, { first: ["1.0625-1.5"] }. In a question it
// is coloured there with the answer, and in a work everywhere, once all its questions are answered.
// voices: in a question, the ones that it is about, as a list, or as one for each place: { "7.5": ["first"] }.
// A piece that starts with an upbeat counts its bars from the one after it.
function upbeat(work) {
  if (typeof work.voices.first !== 'string') return 0;
  const [start, second, third] = readPiece(work.voices).measures;
  return second - start < third - second ? 1 : 0;
}

function pieceSections(works, help) {
  let open = works.reduce((sum, work) => sum + work.passages.length, 0);
  const closing = el('div', '');
  const passage = (work, whole, done, { bars: [from, to], ...questions }) => {
    const cut = (voice) => voice.split(' | ').slice(from - 1, to).join(' | ');
    const voicesHere = Object.fromEntries(Object.entries(work.voices).map(([name, voice]) => [name, cut(voice)]));
    const piece = readPiece(voicesHere);
    const example = makeExample({
      voices: voicesHere, leads: work.leads, signature: work.signature,
      part: true, excerpt: true, labels: false, asked: true, pickVoices: Array.isArray(work.pickVoices) ? work.pickVoices : work.pickVoices && ui.satb, clefs: whole.clefs, turns: work.turns, firstBar: from,
      onPick: ({ bar, at, voice }) => asked.pick(at < 1 ? String(from + bar + at) : `${from + bar}+${at}`, voice),
    });
    examples.push(example);
    const momentOf = (place) => {
      const [bar, late] = place.split('+').map(Number);
      return { bar: Math.floor(bar) - from, at: late ?? bar % 1 };
    };
    const asked = askInScore(questions, (places, all, { voices, colour, chains, entering }, clash) => {
      if (chains) {
        // Each is shown from its preparation to its step down, and one that is half found up to the clash.
        const shown = [...places.flatMap((place) => [chains[place].from, place, chains[place].to].map((at) => [at, chains[place].voices])),
          ...(clash ? [chains[clash].from, clash].map((at) => [at, chains[clash].voices]) : [])];
        return example.answer(shown.map(([at]) => momentOf(at)), shown.map(([, about]) => about), true);
      }
      example.answer(places.map(momentOf), places.map((place) => (Array.isArray(voices) ? voices : voices?.[place])), !all, places.map((place) => entering?.[place]));
      if (all && colour) example.colour(colour);
    }, () => {
      done();
      if (--open) return;
      closing.replaceChildren(...closingText());
      finish();
    }, () => example.clear(), (answer, tapped, { voices, chains }) => {
      // A tap on a note that still sounds counts for the moment where it began to matter.
      const about = chains?.[answer]?.voices ?? (Array.isArray(voices) ? voices : voices?.[answer]) ?? (piece.names.length === 2 ? piece.names : null);
      return Boolean(about) && stillSounds(piece, momentOf(answer), momentOf(tapped), about);
    });
    return el('div', 'passage', work.one ? '' : el('p', 'soft', t('barsFrom', { from: Math.max(1, from - upbeat(work)), to: to - upbeat(work) })), example.node, asked.node);
  };
  const sections = works.map((work) => {
    // one: a piece so short that the passage is all of it. Then it is shown once.
    const whole = work.one ? {} : makeExample({ voices: work.voices, leads: work.leads, signature: work.signature, turns: work.turns, part: true, labels: false, pickVoices: Array.isArray(work.pickVoices) ? work.pickVoices : work.pickVoices && ui.satb });
    if (!work.one) examples.push(whole);
    let left = work.passages.length;
    const done = () => { if (!--left && work.colour) whole.colour(work.colour); };
    return el('section', 'rule', ...aboutPiece(work), work.words ? el('p', 'soft', work.words) : '', whole.node ?? '', ...work.passages.map((p) => passage(work, whole, done, p)));
  });
  return [el('p', 'soft', help), ...sections, closing, sourcesOf()];
}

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
  return el('section', 'card questions', el('h2', '', ui.checkYourself), el('p', 'soft', ui.checkYourselfHelp),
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

const drawAll = () => examples.forEach((example) => example.draw());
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
const reasons = page.rules && step.subject.steps[0].items.find((e) => e.ideas);
const next = el('div', 'onward', ...onward(page, page.compose ? 'button' : undefined)); // there the main button begins a piece
// A page with examples counts as read when you go on from it. The ideas count when you have answered the questions.
if (page.rules || page.list || page.studies || page.faulty || page.chants || page.duets || page.pieces) next.querySelector('a').addEventListener('click', () => markPassed(page.id));
$('#lesson').replaceChildren(
  el('h1', '', page.title), page.intro ? el('p', 'lead', page.intro) : '',
  reasons ? el('p', '', link(`${addressOf(reasons)}#${page.id}`, '', ui.whyThese)) : '',
  step.subject.unfinished ? el('p', 'soft', ui.firstVersion) : '',
  step.subject.branch && step.id === 'ideas' ? el('p', 'soft', lessons.branches[step.subject.branch].about) : '',
  ...(text ? text.childNodes : []),
  page.table ? table(page.table) : '',
  ...(page.rules ?? []).map(ruleSection),
  ...(page.list ? step.items.filter((e) => e.rules).map(listSection) : []),
  ...(page.compose ? composeSections(page, examples) : []),
  page.write ? ownSection() : '',
  ...studiesOf(page).map(studySection),
  ...(page.faulty ?? []).map(faultySection),
  page.further ? further(page.further) : '',
  ...(page.chants ? chantSections() : []),
  ...(page.duets ? pieceSections(page.duets, ui.duetHelp) : []),
  ...(page.pieces ? pieceSections(page.pieces, ui.pieceHelp) : []),
  ...(page.questions ? [questions()] : []),
  ...(page.groups ? groups() : []),
  next,
);
drawPath(page);
drawAll();
if (location.hash) $(location.hash)?.scrollIntoView();
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(drawAll, 100); });
