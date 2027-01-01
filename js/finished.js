// How a question in a score shows that it is done: a line when all of its notes are found, which light up once,
// and a tick that is remembered.

import { el } from './page.js';
import { ui, t } from './content.js';
import { store } from './store.js';

// "✓ All 5 found", or nothing where there was only one thing to find.
export const allFound = (count) => (count > 1 ? el('strong', 'good all-found', '✓ ' + (count === 2 ? ui.foundBoth : t('foundAll', { count }))) : '');

export function tick() {
  const mark = el('span', 'good tick', ' ✓');
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', ui.questionDone);
  return mark;
}

// The notes in this card that are marked as found pulse a few times.
export function flash(node) {
  node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 1400);
}

// Which questions you have answered yourself. A question is known by the music it is about, its words and its answer,
// so a new question starts without a tick.
export function remembered(page, { ask, all, any }, of) {
  let hash = 0;
  for (const letter of JSON.stringify([of, ask, all ?? any])) hash = (Math.imul(hash, 31) + letter.codePointAt(0)) >>> 0;
  const key = `answered.${page.slice(0, 50)}-${hash.toString(36)}`;
  return { get: () => store.get(key, false) === true, set: () => store.set(key, true) };
}
