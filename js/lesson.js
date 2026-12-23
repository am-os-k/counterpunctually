// A lesson: a short text with examples you can play, then its exercises.

import { $, store, el, link, addressOf, lessonAddress, startPage } from './page.js';
import { ui, lessons, allLessons, byId, kindOf, t } from './content.js';
import { makeExample } from './example.js';

await document.fonts.ready;
window.VexFlow.setFonts('Bravura', 'Academico');

const wanted = new URLSearchParams(location.search).get('lesson');
const lesson = allLessons.find((l) => l.id === wanted) ?? allLessons[0];
const following = allLessons[allLessons.indexOf(lesson) + 1];
const examples = [];

const parts = lessons.lessons[lesson.id].blocks.map((block) => {
  if (block.text) return el('p', '', block.text);
  if (block.list) return el('ul', '', ...block.list.map((text) => el('li', '', text)));
  const example = makeExample({ ...block, side: el('strong', block.good ? 'good' : 'bad', block.good ? ui.soundsRight : ui.soundsWrong) });
  examples.push(example);
  return example.node;
});
const passed = store.get('passed', []);
const buttons = lesson.exercises.map((id, i) => link(addressOf(byId(id)), 'button',
  el('span', 'soft', `${i + 1} `), kindOf(byId(id)), passed.includes(id) ? el('span', 'good', ' ✓') : null));

const drawAll = () => examples.forEach((example) => example.draw());
await startPage(ui, drawAll);
document.title = lesson.title + ' · ' + ui.appName;
$('#lesson').replaceChildren(
  el('h1', '', lesson.title), ...parts,
  el('h2', '', ui.exercises), el('div', 'exercise-buttons', ...buttons),
  following ? el('p', '', link(lessonAddress(following), '', t('nextLesson', { title: following.title }))) : '',
);
drawAll();
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(drawAll, 100); });
