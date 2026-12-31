// The page where a piece of your own begins: go on with one, write a new cantus firmus, or take one that you wrote before.

import { el, link } from './page.js';
import { ui, mine, titleOf, noCloseText } from './content.js';
import { makeExample } from './example.js';
import { noClose } from './mine.js';
import { works, isFinished, beginWork, exercisesOf, partToWrite, MODES, LENGTHS } from './works.js';

export const openPart = (w) => 'exercise.html?exercise=' + partToWrite(w);

function choice(label, values, chosen) {
  const list = el('select', '', ...values.map(([value, text]) => new Option(text, value)));
  list.value = chosen;
  return { list, node: el('label', '', el('span', 'soft', label), list) };
}

export function composeSections(page, examples) {
  const { kind, earlier } = page.compose;
  const all = works(), here = all.filter((w) => w.item === page.id);
  const begin = (data) => location.assign('exercise.html?exercise=' + partToWrite({ ...data, kind, id: beginWork({ ...data, kind, item: page.id }) }));

  const row = (w) => link(openPart(w), 'button', titleOf(exercisesOf(w).at(-1)), isFinished(w) ? el('span', 'good', ' ✓') : null);
  const going = here.length ? [el('h2', '', ui.pieceHere), el('div', 'exercise-buttons', ...here.map(row))] : [];

  const mode = choice(ui.pieceMode, MODES.map((final) => [final, ui.modeNames[final]]), 'D');
  const bars = choice(ui.pieceBars, LENGTHS.map((n) => [n, n]), 10);
  const position = choice(ui.piecePosition, [['above', ui.pieceAbove], ['below', ui.pieceBelow]], 'above');
  const button = el('button', here.length ? '' : 'main', ui.pieceBegin);
  button.onclick = () => begin({ final: mode.list.value, bars: Number(bars.list.value), position: position.list.value });
  const fresh = [el('h2', '', ui.pieceNew), el('div', 'fields', mode.node, bars.node, position.node, button)];

  // Your melodies, each one once.
  const melodies = new Map([...all.map((w) => w.cantus).filter(Boolean), ...mine.map((m) => m.notes)].map((notes) => [notes.join(), notes]));
  const card = (notes) => {
    const final = notes.at(-1)[0], clash = noClose({ final, cantus: notes });
    const example = makeExample({ notes });
    const add = (where, text) => {
      const node = el('button', '', text);
      node.onclick = () => begin({ final, bars: notes.length, position: where, cantus: notes });
      return node;
    };
    example.node.append(el('p', 'say write', el('strong', '', ui.modeNames[final]), ...(clash ? [] : [add('above', ui.lineAbove), add('below', ui.lineBelow)])),
      clash ? el('p', 'say', noCloseText(clash)) : '');
    examples.push(example);
    return example.node;
  };
  const before = earlier && melodies.size ? [el('section', 'rule', el('h2', '', ui.pieceEarlier), ...[...melodies.values()].map(card))] : [];
  return [...going, ...fresh, ...before];
}
