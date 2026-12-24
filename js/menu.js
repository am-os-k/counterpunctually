// The More menu at the top of every page: what's new, progress, installing and feedback.

import { $, el, load, loadHtml, fill, openDialog } from './page.js';
import { allEntries, makeBackup, readBackup, restore } from './store.js';
import { installWay, askInstall } from './install.js';
import { CHANNEL } from './build.js';

const FEEDBACK = 'https://github.com/am-os-k/counterpunctually/issues/new';

let words;
let version;
let draft = ''; // a message that isn't sent yet stays when you close the window

function button(text, onclick, className = '') {
  const node = el('button', className, text);
  node.type = 'button';
  node.onclick = onclick;
  return node;
}

export async function startMenu() {
  words = await load('content/en/menu.json');
  version = (await (await fetch('VERSION')).text()).trim();
  const menu = $('#more');
  const item = (text, open, ...more) => button(el('span', '', text, ...more), () => { menu.open = false; open(); }, 'quiet');
  menu.querySelector('.menu').replaceChildren(
    item(words.whatsNew, async () => openDialog(await loadHtml('whats-new')),
      el('small', 'soft', fill(CHANNEL ? words.versionBeta : words.version, { version }))),
    item(words.progress, showProgress),
    item(words.install, showInstall),
    item(words.feedback, showFeedback),
  );
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
}

function showProgress() {
  const say = words.progressPage;
  const problem = el('p', 'bad');
  problem.setAttribute('role', 'status');
  const picker = el('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.hidden = true;
  picker.onchange = async () => {
    const file = picker.files[0];
    picker.value = ''; // so the same file can be chosen again
    if (!file) return;
    try {
      if (!restore(readBackup(await file.text()))) throw new Error('failed');
      location.reload(); // shows the new ticks and lines
    } catch (error) {
      problem.textContent = say[error.message] ?? say.wrong;
    }
  };
  openDialog(el('h2', '', words.progress), el('p', '', say.text),
    el('p', 'reasons', button(say.save, saveFile), button(say.restore, () => picker.click())), picker, problem, el('p', 'soft', say.adds));
}

async function saveFile() {
  const now = new Date();
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const file = new File([JSON.stringify(makeBackup(allEntries(), version), null, 1)], `counterpunctually-progress-${day}.json`, { type: 'application/json' });
  // On a phone the share sheet is the way to keep a file.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  const link = el('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function showInstall() {
  const say = words.installPage;
  const way = installWay();
  openDialog(el('h2', '', words.install), el('p', '', say.text),
    way === 'button' ? el('p', '', button(say.install, async () => { await askInstall(); $('#dialog').close(); }, 'main')) : el('p', '', el('strong', '', say.ways[way])),
    ...(['iphone', 'macSafari'].includes(way) ? [el('p', 'soft', say.separate), el('p', 'soft', say.safari)] : []));
}

function showFeedback() {
  const say = words.feedbackPage;
  const text = el('textarea');
  text.maxLength = 1500; // longer messages don't fit in a web address
  text.rows = 5;
  text.value = draft;
  const problem = el('p', 'bad');
  problem.setAttribute('role', 'status');
  text.oninput = () => { draft = text.value; problem.textContent = ''; };
  const send = () => {
    const message = text.value.trim();
    if (!message) { problem.textContent = say.empty; text.focus(); return; }
    const page = location.pathname.split('/').pop() + location.search;
    const url = new URL(FEEDBACK);
    url.searchParams.set('title', message.split('\n')[0].slice(0, 70));
    url.searchParams.set('body', `${message}\n\n---\n${version}${CHANNEL && ' ' + CHANNEL}, ${page || 'index.html'}`);
    window.open(url, '_blank', 'noopener');
  };
  openDialog(el('h2', '', words.feedback), el('p', '', say.text), el('label', 'message', say.label, text), problem,
    el('p', 'soft', say.public + ' ' + say.sends), el('p', '', button(say.go, send, 'main')));
}
