// What every page has around it: "Save and sync" at the top, where a new version shows too, and at the bottom the quiet
// things: about the course, what's new, feedback and installing.

import { $, el, link, load, loadHtml, fill, openDialog, giveFile, pageAddress, pathHere } from './page.js';
import { allEntries, makeBackup, readBackup, restore } from './store.js';
import { loadUpdate, standalone, updateReady } from './install.js';
import { CHANNEL } from './build.js';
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
  const top = $('#more');
  const save = link(pageAddress('save'), 'quiet', words.save);
  const drawSave = () => {
    save.classList.toggle('trouble', Boolean(syncState()?.problem));
    save.title = syncState()?.problem ? words.syncPage.trouble : '';
  };
  drawSave();
  addEventListener('cc-sync', drawSave);
  const update = button(words.update, () => { update.disabled = true; loadUpdate(); }, 'main update');
  update.title = words.updateAbout;
  const drawUpdate = () => {
    update.hidden = !updateReady();
    top.classList.toggle('has-update', updateReady());
  };
  drawUpdate();
  addEventListener('cc-update', drawUpdate);
  top.replaceChildren(update, save);
  const news = fill({ alpha: words.versionAlpha, beta: words.versionBeta }[CHANNEL] ?? words.version, { version });
  $('#dialog').before(el('footer', 'foot',
    link(pageAddress('about'), '', words.about),
    button(`${words.whatsNew} · ${news}`, async () => openDialog(...whatsNew(await loadHtml('whats-new'))), 'quiet news'),
    button(words.feedback, showFeedback, 'quiet'),
    standalone() ? null : link(pageAddress('install'), '', words.install)));
  startSyncing();
  startCounting(version);
}

// The page "Save and sync": the same progress on all your devices, and a file to keep or to bring back.
export function showSaving(sync, progress) {
  if (SERVER) showSync(sync);
  showProgress(progress);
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
  const buttons = (problem.closest('#save') ?? $('#dialog-body')).querySelectorAll('button');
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

function showSync(box) {
  const say = words.syncPage;
  const state = syncState();
  const problem = statusLine();
  const heading = el('h2', '', words.sync);
  const show = () => showSync(box);
  if (!state) {
    const mail = el('div');
    box.replaceChildren(heading, el('p', '', say.text), el('p', 'soft', say.privacy),
      el('h3', '', say.firstDevice), el('p', '', button(say.start, async () => { if (await attempt(problem, async () => { await startSync(); return true; })) show(); }, 'main')),
      el('h3', '', say.otherDevice), ...connect(problem, joinSync), problem, mail);
    canMailCodes().then((can) => { if (can) mail.append(byEmail()); });
    return;
  }
  const code = el('p', 'code', showCode(state.code));
  const copy = button(say.copy, async () => { try { await navigator.clipboard.writeText(showCode(state.code)); copy.textContent = say.copied; } catch { getSelection().selectAllChildren(code); } });
  problem.textContent = words.problems[state.problem] ?? '';
  const when = state.at ? el('p', 'soft', fill(say.last, { time: new Date(state.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })) : null;
  const act = (run) => async () => { if (await attempt(problem, async () => { await run(); return true; })) show(); };
  const risky = (label, about, run) => el('div', '', button(label, act(run)), el('p', 'soft', about));
  box.replaceChildren(heading, el('p', '', say.yourCode), code, el('p', 'reasons', copy, button(say.now, async () => {
    const news = await attempt(problem, async () => ({ came: await syncNow() }));
    if (news?.came) location.reload(); else if (news) show();
  })), el('p', '', el('strong', '', state.mail ? say.mail.keepIt : say.keepIt)), problem, ...(when ? [when] : []),
  el('details', '', el('summary', '', say.more), risky(say.change, state.mail ? say.mail.changeAbout : say.changeAbout, changeCode), risky(say.stop, say.stopAbout, stopHere), risky(say.remove, say.removeAbout, removeCopy)));
}

function showProgress(box) {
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
  box.replaceChildren(el('h2', '', words.progress), el('p', '', say.text),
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
