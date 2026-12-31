// The page where a piece of your own begins: go on with one, write a new cantus firmus, or take one that you wrote before.

import { el, link } from './page.js';
import { ui, t, mine, titleOf, noCloseText } from './content.js';
import { makeExample } from './example.js';
import { noClose } from './mine.js';
import { KINDS, placesFor, movesIn, lineTo } from './practice.js';
import { works, isFinished, beginWork, exercisesOf, partToWrite, MODES, lengthsFor } from './works.js';

export const openPart = (w) => 'exercise.html?exercise=' + partToWrite(w);

function choice(label, values, chosen) {
  const list = el('select', '', ...values.map(([value, text]) => new Option(text, value)));
  list.value = chosen;
  return { list, node: el('label', '', el('span', 'soft', label), list) };
}

export function composeSections(page, examples) {
  const { kind } = page.compose, many = placesFor(kind).length > 2;
  const all = works(), here = all.filter((w) => w.item === page.id);
  const begin = (data) => location.assign('exercise.html?exercise=' + partToWrite({ ...data, kind, id: beginWork({ ...data, kind, item: page.id }) }));

  const row = (w) => link(openPart(w), 'button', titleOf(exercisesOf(w).at(-1)), isFinished(w) ? el('span', 'good', ' ✓') : null);
  const going = here.length ? [el('h2', '', ui.pieceHere), el('div', 'exercise-buttons', ...here.map(row))] : [];

  // With three or four voices you first say where the cantus firmus goes, and which voice has more than one note in a bar.
  const voices = (names) => names.map((name) => [name, t(name)]);
  const firmus = many && choice(ui.pieceFirmus, voices(placesFor(kind)), placesFor(kind).at(-1));
  const moving = movesIn(kind) && choice(ui.pieceMoving[KINDS[kind].trio], voices(placesFor(kind)), placesFor(kind)[0]);
  if (moving) { // never the same voice: then the two change places
    const seen = [firmus, moving].map(({ list }) => list.value);
    [firmus, moving].forEach(({ list }, i, both) => {
      list.onchange = () => {
        const other = both[1 - i].list;
        if (other.value === list.value) other.value = seen[i];
        both.forEach((each, k) => { seen[k] = each.list.value; });
      };
    });
  }
  const placed = () => ({ position: firmus.list.value, moving: moving ? moving.list.value : undefined });
  const where = many ? [el('h2', '', ui.pieceVoices), el('div', 'fields', firmus.node, moving ? moving.node : null)] : [];

  const mode = choice(ui.pieceMode, MODES.map((final) => [final, ui.modeNames[final]]), 'D');
  const bars = choice(ui.pieceBars, lengthsFor(kind).map((n) => [n, n]), many ? 7 : 10);
  const position = !many && choice(ui.piecePosition, [['above', ui.pieceAbove], ['below', ui.pieceBelow]], 'above');
  const button = el('button', here.length ? '' : 'main', ui.pieceBegin);
  button.onclick = () => begin({ final: mode.list.value, bars: Number(bars.list.value), ...(many ? placed() : { position: position.list.value }) });
  const fresh = [el('h2', '', ui.pieceNew), el('div', 'fields', mode.node, bars.node, many ? null : position.node, button)];

  // Your melodies, each one once.
  const melodies = new Map([...all.map((w) => w.cantus).filter(Boolean), ...mine.map((m) => m.notes)].map((notes) => [notes.join(), notes]));
  const card = (notes) => {
    const final = notes.at(-1)[0], clash = noClose({ final, ...lineTo(kind, notes, placesFor(kind)[0]) });
    const example = makeExample({ notes });
    const add = (text, places) => {
      const node = el('button', '', text);
      node.onclick = () => begin({ final, bars: notes.length, cantus: notes, ...places() });
      return node;
    };
    example.node.append(el('p', 'say write', el('strong', '', ui.modeNames[final]), ...(clash ? [] : many ? [add(ui.pieceUse, placed)] : [add(ui.lineAbove, () => ({ position: 'above' })), add(ui.lineBelow, () => ({ position: 'below' }))])),
      clash ? el('p', 'say', noCloseText(clash)) : '');
    examples.push(example);
    return example.node;
  };
  const before = melodies.size ? [el('section', 'rule', el('h2', '', ui.pieceEarlier), ...[...melodies.values()].map(card))] : [];
  return [...going, ...where, ...fresh, ...before];
}
