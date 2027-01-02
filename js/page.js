// What every page needs: texts, storage, and the buttons at the top.

import { store } from './store.js';
import { startMenu } from './menu.js';
import { startApp, colourTop } from './install.js';
import { CHANNEL, OWN_ADDRESSES } from './build.js';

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
export const isDrill = (e) => Boolean(e.changes || e.list);
export const addressOf = (e) => (OWN_ADDRESSES ? e.address : (e.reading ? 'lesson.html?lesson=' : e.quiz ? 'quiz.html?quiz=' : isDrill(e) ? 'exercise.html?drill=' : 'exercise.html?exercise=') + e.id);

// Where this page is in the app, like "cantus-firmus/ideas" or "lesson.html".
// A "/" at the end makes no difference: the live server puts one behind a page's address.
export const pathHere = () => decodeURIComponent(location.pathname).slice(new URL('.', document.baseURI).pathname.length).replace(/\/$/, '');

// The page says what it shows. Older links, like lesson.html?lesson=cantus-ideas, move on to the page's own address.
export async function showsItem(id, address) {
  document.documentElement.dataset.item = id; // js/count.js uses it
  if (!OWN_ADDRESSES || address.includes('?') || pathHere() === address) return; // with a "?" it is about a melody of your own
  location.replace(address + location.hash);
  await new Promise(() => {}); // nothing is drawn here anymore
}

export function markPassed(id) {
  store.set('done.' + id, true);
}

// A text with markup, from our own files only.
export async function loadHtml(name) {
  const box = document.createElement('div');
  box.innerHTML = await (await fetch(`content/en/${name}.html`)).text();
  return box;
}

export function openDialog(...content) {
  $('#dialog-body').replaceChildren(...content);
  const dialog = $('#dialog');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  // Ready to type or press, as far as the window has something for that. Else the focus stays on Close.
  $('#dialog-body').querySelector('button, input:not([type=file], .unseen), textarea')?.focus();
}

// Besides its button and Esc, a click or tap beside a window closes it.
function closeBeside(dialog) {
  const beside = (e) => {
    const box = dialog.getBoundingClientRect();
    return e.target === dialog && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
  };
  let began = false; // selecting text and letting go outside is not a click beside the window
  dialog.addEventListener('pointerdown', (e) => (began = beside(e)));
  dialog.addEventListener('click', (e) => began && beside(e) && dialog.close());
}

// The address of a page that isn't part of the course, such as "about".
export const pageAddress = (name) => (OWN_ADDRESSES ? name : name + '.html');

// The row at the top leaves when you scroll down and comes back when you scroll up. Exercises and questions keep it as it is.
function hideOnScroll(header) {
  if (document.body.classList.contains('exercise') || $('#quiz')) return;
  header.classList.add('scrolls');
  let last = 0;
  addEventListener('scroll', () => {
    // Never past the ends, where Safari lets the page bounce.
    const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight));
    if (y > header.offsetHeight && Math.abs(y - last) <= 4) return;
    header.classList.toggle('away', y > header.offsetHeight && y > last && !$('#more').open);
    last = y;
  }, { passive: true });
  header.addEventListener('focusin', () => header.classList.remove('away'));
}

// Fills in the words marked data-t, and makes the buttons at the top work.
export async function startPage(ui, onTheme = () => {}) {
  if (CHANNEL) document.documentElement.classList.add(CHANNEL); // alpha or beta: the main site stays plain
  $$('[data-t]').forEach((node) => (node.textContent = ui[node.dataset.t]));
  $$('[data-label]').forEach((node) => {
    node.setAttribute('aria-label', ui[node.dataset.label]);
    if (node.tagName === 'BUTTON') node.title = ui[node.dataset.label];
  });
  // From an exercise, "How it works" opens at the part about writing notes.
  $('#help').onclick = () => location.assign(pageAddress('how-it-works') + (document.body.classList.contains('exercise') ? '#notes' : ''));
  hideOnScroll($('header'));
  closeBeside($('#dialog'));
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

// Gives someone a file. On a phone the share sheet is the way to keep one.
export async function giveFile(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  const link = el('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
