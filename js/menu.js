// The More menu at the top of every page: what's new, progress, installing and feedback.

import { $, el, load, loadHtml, fill, openDialog } from './page.js';
import { allEntries, makeBackup, readBackup, restore } from './store.js';
import { installWay, askInstall } from './install.js';
import { CHANNEL } from './build.js';
import { readCode, showCode } from './code.js';
import { canCount, isCounting, setCounting, startCounting } from './count.js';
import { SERVER, ask, changeCode, joinSync, removeCopy, startSync, startSyncing, stopHere, syncNow, syncState } from './sync.js';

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
  const syncNote = el('small', 'soft');
  const drawNote = () => {
    const state = syncState();
    syncNote.textContent = !state ? words.syncPage.off : state.problem ? words.syncPage.trouble : words.syncPage.on;
  };
  drawNote();
  addEventListener('cc-sync', drawNote);
  const item = (text, open, ...more) => button(el('span', '', text, ...more), () => { menu.open = false; open(); }, 'quiet');
  menu.querySelector('.menu').replaceChildren(
    item(words.whatsNew, async () => openDialog(await loadHtml('whats-new')),
      el('small', 'soft', fill(CHANNEL ? words.versionBeta : words.version, { version }))),
    SERVER ? item(words.sync, showSync, syncNote) : '',
    item(words.progress, showProgress),
    item(words.install, showInstall),
    item(words.feedback, showFeedback),
  );
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu.open = false; });
  startSyncing();
  startCounting(version);
}

// Under "How it works": what is counted, and a way to say no.
export function countChoice() {
  if (!canCount()) return '';
  const box = el('input');
  box.type = 'checkbox';
  box.checked = isCounting();
  box.onchange = () => setCounting(box.checked);
  return el('div', '', el('h3', '', words.counts.title), el('p', '', words.counts.text), el('label', '', box, words.counts.choice));
}

// Runs one of the actions of js/sync.js. The buttons wait, and a problem is shown in words.
async function attempt(problem, run) {
  const buttons = $('#dialog-body').querySelectorAll('button');
  buttons.forEach((b) => (b.disabled = true));
  problem.textContent = '';
  try { return await run(); } catch (error) {
    problem.textContent = words.problems[error.message] ?? words.problems.server;
    return undefined;
  } finally { buttons.forEach((b) => (b.disabled = false)); }
}

function statusLine() {
  const node = el('p', 'bad');
  node.setAttribute('role', 'status');
  return node;
}

function showSync() {
  const say = words.syncPage;
  const state = syncState();
  const problem = statusLine();
  const heading = el('h2', '', words.sync);
  if (!state) {
    const field = el('input', 'code');
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.placeholder = 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX';
    const join = async () => {
      const code = readCode(field.value);
      if (!code) { problem.textContent = say.typo; field.focus(); return; }
      if ((await attempt(problem, async () => { await joinSync(code); return true; }))) location.reload();
    };
    field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); join(); } };
    openDialog(heading, el('p', '', say.text), el('p', 'soft', say.privacy),
      el('h3', '', say.firstDevice), el('p', '', button(say.start, async () => { if (await attempt(problem, async () => { await startSync(); return true; })) showSync(); }, 'main')),
      el('h3', '', say.otherDevice), el('label', 'message', say.enter, field), el('p', '', button(say.join, join)), problem);
    return;
  }
  const code = el('p', 'code', showCode(state.code));
  const copy = button(say.copy, async () => { try { await navigator.clipboard.writeText(showCode(state.code)); copy.textContent = say.copied; } catch { getSelection().selectAllChildren(code); } });
  problem.textContent = words.problems[state.problem] ?? '';
  const when = state.at ? el('p', 'soft', fill(say.last, { time: new Date(state.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })) : null;
  const act = (run) => async () => { if (await attempt(problem, async () => { await run(); return true; })) showSync(); };
  const risky = (label, about, run) => el('div', '', button(label, act(run)), el('p', 'soft', about));
  openDialog(heading, el('p', '', say.yourCode), code, el('p', 'reasons', copy, button(say.now, async () => {
    const news = await attempt(problem, async () => ({ came: await syncNow() }));
    if (news?.came) location.reload(); else if (news) showSync();
  })), el('p', '', el('strong', '', say.keepIt)), problem, when,
  el('details', '', el('summary', '', say.more), risky(say.change, say.changeAbout, changeCode), risky(say.stop, say.stopAbout, stopHere), risky(say.remove, say.removeAbout, removeCopy)));
}

function showProgress() {
  const say = words.progressPage;
  const problem = statusLine();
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
  const opened = Date.now();
  const text = el('textarea');
  text.maxLength = SERVER ? 2000 : 1500; // longer messages don't fit in a web address
  text.rows = 5;
  text.value = draft;
  const problem = statusLine();
  text.oninput = () => { draft = text.value; problem.textContent = ''; };
  const about = `${version}${CHANNEL && ' ' + CHANNEL}, ${location.pathname.split('/').pop() + location.search || 'index.html'}`;
  const start = [el('h2', '', words.feedback), el('p', '', say.text), el('label', 'message', say.label, text)];
  const checked = (run) => () => {
    if (text.value.trim()) return run(text.value.trim());
    problem.textContent = say.empty;
    return text.focus();
  };
  if (!SERVER) {
    const send = checked((message) => {
      const url = new URL(FEEDBACK);
      url.searchParams.set('title', message.split('\n')[0].slice(0, 70));
      url.searchParams.set('body', `${message}\n\n---\n${about}`);
      window.open(url, '_blank', 'noopener');
    });
    openDialog(...start, problem, el('p', 'soft', say.public + ' ' + say.sends), el('p', '', button(say.go, send, 'main')));
    return;
  }
  const email = el('input');
  email.type = 'email';
  email.autocomplete = 'email';
  const trap = el('input', 'unseen'); // people don't see it, but programs that send spam fill it in
  trap.name = 'website';
  trap.tabIndex = -1;
  trap.autocomplete = 'off';
  trap.setAttribute('aria-hidden', 'true');
  const send = checked(async (message) => {
    if (!email.checkValidity()) { problem.textContent = say.wrongEmail; email.focus(); return; }
    const sent = await attempt(problem, async () => {
      await new Promise((done) => setTimeout(done, Math.max(0, 3100 - (Date.now() - opened)))); // quicker looks like spam
      return ask({ op: 'feedback', message, email: email.value, about, website: trap.value, ms: Date.now() - opened });
    });
    if (!sent) return;
    draft = '';
    openDialog(el('h2', '', words.feedback), el('p', '', say.thanks));
  });
  openDialog(...start, el('label', 'message', say.email, email), trap, problem, el('p', 'soft', say.sends), el('p', '', button(say.send, send, 'main')));
}
