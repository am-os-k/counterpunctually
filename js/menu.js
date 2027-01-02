// The More menu at the top of every page: what's new, progress, installing and feedback. A new version shows here too.

import { $, el, load, loadHtml, fill, openDialog, giveFile, pathHere } from './page.js';
import { allEntries, makeBackup, readBackup, restore } from './store.js';
import { loadUpdate, updateReady } from './install.js';
import { CHANNEL, COMPOSE, OWN_ADDRESSES } from './build.js';
import { readCode, showCode } from './code.js';
import { canCount, isCounting, setCounting, startCounting } from './count.js';
import { SERVER, ask, canMailCodes, changeCode, joinSync, mailCode, removeCopy, startSync, startSyncing, stopHere, syncNow, syncState, useMailedCode } from './sync.js';

let words;
let version;
let draft = ''; // a message that isn't sent yet stays when you close the window

function button(text, onclick, className = '') {
  const node = el('button', className, text);
  node.type = 'button';
  node.onclick = onclick;
  return node;
}

// The newest version is open. The three before it are folded, each with a few words on what it is about (data-about), and
// everything older is behind one line.
function whatsNew(text) {
  const versions = [...text.querySelectorAll('h3')].map((heading) => ({ heading, list: heading.nextElementSibling }));
  const [newest, ...before] = versions;
  const folded = before.slice(0, 3).map(({ heading, list }) =>
    el('details', 'version', el('summary', '', el('strong', '', heading.textContent), el('span', 'soft', heading.dataset.about ?? '')), list));
  const older = before.slice(3).flatMap(({ heading, list }) => [heading, list]);
  return [text.querySelector('h2'), newest.heading, newest.list, ...folded,
    older.length ? el('details', 'older', el('summary', '', words.earlier), ...older) : ''];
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
  const update = button(el('span', '', words.update, el('small', '', words.updateAbout)), () => { update.disabled = true; loadUpdate(); }, 'main update');
  const drawUpdate = () => {
    update.hidden = !updateReady();
    menu.classList.toggle('has-update', updateReady());
    if (updateReady()) menu.querySelector('summary').setAttribute('aria-label', words.moreWithUpdate);
  };
  drawUpdate();
  addEventListener('cc-update', drawUpdate);
  menu.querySelector('.menu').replaceChildren(
    update,
    item(words.work, () => location.assign(OWN_ADDRESSES ? 'your-work' : 'your-work.html')),
    COMPOSE ? item(words.compose, () => location.assign(OWN_ADDRESSES ? 'compose' : 'compose.html')) : '',
    item(words.whatsNew, async () => openDialog(...whatsNew(await loadHtml('whats-new'))),
      el('small', 'soft', fill({ alpha: words.versionAlpha, beta: words.versionBeta }[CHANNEL] ?? words.version, { version }))),
    SERVER ? item(words.sync, showSync, syncNote) : '',
    item(words.progress, showProgress),
    item(words.install, () => location.assign(OWN_ADDRESSES ? 'install' : 'install.html')),
    item(words.feedback, showFeedback),
    item(words.about, () => location.assign(OWN_ADDRESSES ? 'about' : 'about.html')),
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

function codeField() {
  const field = el('input', 'code');
  field.autocomplete = 'off';
  field.spellcheck = false;
  field.placeholder = 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX';
  return field;
}

// A field for a code and the button that connects this device with it.
function connect(problem, use) {
  const say = words.syncPage;
  const field = codeField();
  const join = async () => {
    const code = readCode(field.value);
    if (!code) { problem.textContent = say.typo; field.focus(); return; }
    if ((await attempt(problem, async () => { await use(code); return true; }))) location.reload();
  };
  field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); join(); } };
  return [el('label', 'message', say.enter, field), el('p', '', button(say.join, join))];
}

// A code that belongs to an email address, for who would rather not keep one.
function byEmail() {
  const say = words.syncPage.mail;
  const problem = statusLine();
  const email = el('input');
  email.type = 'email';
  email.autocomplete = 'email';
  const entry = el('div');
  const send = async () => {
    const address = email.value.trim();
    if (!/^\S+@\S+\.\S+$/.test(address) || !email.checkValidity()) { problem.textContent = words.feedbackPage.wrongEmail; email.focus(); return; }
    if (!(await attempt(problem, () => mailCode(address)))) return;
    entry.replaceChildren(el('p', '', say.sent), ...connect(problem, useMailedCode));
  };
  email.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
  return el('details', '', el('summary', '', say.title), el('p', 'soft', say.about), el('label', 'message', say.address, email), el('p', '', button(say.send, send)), entry, problem);
}

function showSync() {
  const say = words.syncPage;
  const state = syncState();
  const problem = statusLine();
  const heading = el('h2', '', words.sync);
  if (!state) {
    const mail = el('div');
    openDialog(heading, el('p', '', say.text), el('p', 'soft', say.privacy),
      el('h3', '', say.firstDevice), el('p', '', button(say.start, async () => { if (await attempt(problem, async () => { await startSync(); return true; })) showSync(); }, 'main')),
      el('h3', '', say.otherDevice), ...connect(problem, joinSync), problem, mail);
    canMailCodes().then((can) => { if (can) mail.append(byEmail()); });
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
  })), el('p', '', el('strong', '', state.mail ? say.mail.keepIt : say.keepIt)), problem, when,
  el('details', '', el('summary', '', say.more), risky(say.change, state.mail ? say.mail.changeAbout : say.changeAbout, changeCode), risky(say.stop, say.stopAbout, stopHere), risky(say.remove, say.removeAbout, removeCopy)));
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
  await giveFile(new File([JSON.stringify(makeBackup(allEntries(), version), null, 1)], `counterpunctually-progress-${day}.json`, { type: 'application/json' }));
}

function showFeedback() {
  const say = words.feedbackPage;
  const opened = Date.now();
  const text = el('textarea');
  text.maxLength = 2000;
  text.rows = 5;
  text.value = draft;
  const problem = statusLine();
  text.oninput = () => { draft = text.value; problem.textContent = ''; };
  const about = `${version}${CHANNEL && ' ' + CHANNEL}, ${pathHere() + location.search || 'index.html'}`;
  const start = [el('h2', '', words.feedback), el('p', '', say.text), el('label', 'message', say.label, text)];
  const checked = (run) => () => {
    if (text.value.trim()) return run(text.value.trim());
    problem.textContent = say.empty;
    return text.focus();
  };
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
