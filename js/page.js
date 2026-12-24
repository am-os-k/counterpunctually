// What every page needs: texts, storage, and the buttons at the top.

import { store } from './store.js';
import { startMenu } from './menu.js';
import { startApp, colourTop } from './install.js';

export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];

export const load = (path) => fetch(path).then((r) => r.json());

export { store };

// Small helper: el('p', 'soft', 'text') or el('div', '', child, child)
export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c != null)); // null and undefined are left out
  return node;
}

export function link(href, className, ...children) {
  const node = el('a', className, ...children);
  node.href = href;
  return node;
}

// A sentence with {names} filled in.
export const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? '');

// Where an exercise or a drill can be opened.
export const isDrill = (e) => Boolean(e.changes);
export const addressOf = (e) => (e.reading ? 'lesson.html?lesson=' : e.quiz ? 'quiz.html?quiz=' : isDrill(e) ? 'exercise.html?drill=' : 'exercise.html?exercise=') + e.id;

export function markPassed(id) {
  store.set('passed', [...new Set([...store.get('passed', []), id])]);
}

// A text with markup, from our own files only.
export async function loadHtml(name) {
  const box = document.createElement('div');
  box.innerHTML = await (await fetch(`content/en/${name}.html`)).text();
  return box;
}

export function openDialog(...content) {
  $('#dialog-body').replaceChildren(...content);
  if (!$('#dialog').open) $('#dialog').showModal();
}

// Fills in the words marked data-t, and makes the buttons at the top work.
export async function startPage(ui, onTheme = () => {}) {
  $$('[data-t]').forEach((node) => (node.textContent = ui[node.dataset.t]));
  $$('[data-label]').forEach((node) => {
    node.setAttribute('aria-label', ui[node.dataset.label]);
    if (node.tagName === 'BUTTON') node.title = ui[node.dataset.label];
  });
  $('#help').onclick = async () => openDialog(await loadHtml('help'));
  $('#theme').onclick = () => {
    const dark = getComputedStyle(document.documentElement).colorScheme.includes('dark');
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('cc.theme', document.documentElement.dataset.theme); } catch { /* not saved */ }
    colourTop();
    onTheme();
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { colourTop(); onTheme(); });
  colourTop();
  await startMenu();
  startApp();
}
