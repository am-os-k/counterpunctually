// A lesson: a short text with examples you can play, then its exercises.

import { $, load, store, el, link, fill, addressOf, lessonAddress, startPage } from './page.js';
import { note, interval } from './music.js';
import { bestClef, leapMark } from './melody.js';
import { Score } from './score.js';
import { playNotes, silence, loadInstrument } from './sound.js';

const [ui, lessons, course, tunes] = await Promise.all([
  load('content/en/ui.json'),
  load('content/en/lessons.json'),
  load('content/course.json'),
  load('content/exercises/melody.json'),
]);
await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const inOrder = course.flatMap((part) => part.lessons ?? []);
const wanted = new URLSearchParams(location.search).get('lesson');
const lesson = inOrder.find((l) => l.id === wanted) ?? inOrder[0];
const { title, blocks } = lessons.lessons[lesson.id];
const settings = { sound: 'piano', bpm: 86, ...store.get('settings', {}) };

// --------------------------------------------------------------- examples

const pictures = []; // draws every example again, for a new width or theme
let stop = () => {};

function example({ notes, good, bars = [] }) {
  const line = notes.map(note);
  const box = el('div', 'example-score');
  const play = el('button', '', '▶');
  play.setAttribute('aria-label', ui.play);
  const steps = line.map((n) => n.step);
  const score = new Score(box);
  let playing = null;
  const draw = () => score.draw({
    line,
    range: [line[steps.indexOf(Math.min(...steps))], line[steps.indexOf(Math.max(...steps))]],
    above: true,
    clefs: { line: bestClef(line) },
    playing,
    noteClass: line.map((_, i) => (bars.includes(i + 1) ? 'wrong' : '')),
    labels: [],
    motions: [],
    moves: line.map((n, i) => (i && Math.abs(n.step - line[i - 1].step) > 1
      ? { label: interval(line[i - 1], n).label, kind: leapMark(line[i - 1], n)?.level === 'mistake' ? 'wrong' : '' } : null)),
  });
  pictures.push(draw);

  play.onclick = async () => {
    const wasPlaying = playing !== null;
    stop();
    if (wasPlaying) return;
    const timers = [];
    let stopped = false;
    stop = () => {
      stopped = true;
      timers.forEach(clearTimeout);
      silence();
      playing = null;
      play.textContent = '▶';
      play.setAttribute('aria-label', ui.play);
      draw();
      stop = () => {};
    };
    const mine = stop;
    playing = 0;
    play.textContent = '■';
    play.setAttribute('aria-label', ui.stop);
    draw();
    try { await loadInstrument(settings.sound); } catch { return mine(); }
    if (stopped) return;
    const length = 120 / settings.bpm;
    playNotes(settings.sound, line.map((n, i) => ({ midi: n.midi, at: i * length, length }))).catch(mine);
    line.forEach((_, i) => timers.push(setTimeout(() => { playing = i; draw(); score.center(i); }, i * length * 1000)));
    timers.push(setTimeout(mine, line.length * length * 1000));
  };
  return el('div', 'card example', el('div', 'example-side', play, el('strong', good ? 'good' : 'bad', good ? ui.soundsRight : ui.soundsWrong)), box);
}

// ------------------------------------------------------------------- page

const passed = store.get('passed', []);
const parts = blocks.map((block) => {
  if (block.text) return el('p', '', block.text);
  if (block.list) return el('ul', '', ...block.list.map((text) => el('li', '', text)));
  return example(block);
});
const buttons = lesson.exercises.map((id, i) => {
  const e = tunes.exercises.find((x) => x.id === id);
  const name = e.changes ? ui.drills : e.blank === 'all' ? ui.modeNames[tunes.tunes[e.tune][0][0]] : ui.fillIn;
  return link(addressOf(e), 'button', el('span', 'soft', `${i + 1} `), name, passed.includes(id) ? el('span', 'good', ' ✓') : null);
});
await startPage(ui, () => pictures.forEach((draw) => draw()));
document.title = title + ' · ' + ui.appName;
const at = inOrder.indexOf(lesson);
$('#lesson').replaceChildren(
  el('h1', '', el('span', 'soft', `${at + 1} `), title), ...parts,
  el('h2', '', ui.exercises), el('div', 'exercise-buttons', ...buttons),
  inOrder[at + 1] ? el('p', '', link(lessonAddress(inOrder[at + 1]), '', fill(ui.nextLesson, { title: lessons.lessons[inOrder[at + 1].id].title }))) : '',
);
pictures.forEach((draw) => draw());
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => pictures.forEach((draw) => draw()), 100); });
