// The private page with the counts (js/count.js) and the messages from the feedback form.

import { $, el } from './page.js';
import { subjects, titleOf } from './content.js';
import { ask } from './sync.js';
import { countState, isCounting, setCounting } from './count.js';

const KEY = 'cc.stats'; // the key, kept in this browser
const PERIODS = { 7: '7 days', 31: '31 days', 92: '3 months', 365: 'A year' };
const show = { days: 31, channel: 'alpha' };
let report;

const button = (text, pressed, onclick) => {
  const node = el('button', '', text);
  if (pressed !== null) node.setAttribute('aria-pressed', pressed);
  node.onclick = onclick;
  return node;
};
const isoDay = (daysAgo) => new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10);
const read = (day, name) => report.days[day]?.[`${show.channel}.${name}`] ?? 0;
const total = (days, name) => days.reduce((sum, day) => sum + read(day, name), 0);
const lastDays = (n) => Array.from({ length: n }, (_, i) => isoDay(n - 1 - i));

function askKey(problem = '') {
  const field = el('input', 'code');
  field.type = 'password';
  field.autocomplete = 'off';
  const form = el('form', 'card part', el('h1', '', 'Counts'), el('label', 'message', 'The key (COUNTS_KEY in Scaleway)', field), el('p', 'bad', problem), el('button', 'main', 'Open'));
  form.onsubmit = (event) => {
    event.preventDefault();
    localStorage.setItem(KEY, JSON.stringify(field.value.trim()));
    open();
  };
  $('#stats').replaceChildren(form);
  field.focus();
}

async function open() {
  const key = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (!key) return askKey();
  try {
    report = await ask({ op: 'report', key, days: Math.max(31, show.days) }); // the month needs 31 days
  } catch (error) {
    if (error.message !== 'refused') return askKey('The server could not be reached. Try again later.');
    localStorage.removeItem(KEY);
    return askKey('That is not the right key, or COUNTS_KEY is not set yet.');
  }
  return draw();
}

const tile = (label, number, about) => el('div', 'card tile', el('span', 'soft', label), el('strong', '', number.toLocaleString('en')), el('small', 'soft', about));

function table(heads, rows) {
  return el('table', '', el('thead', '', el('tr', '', ...heads.map((h) => el('th', '', h)))), el('tbody', '', ...rows.map((row) => el('tr', '', ...row.map((cell) => el('td', '', cell))))));
}

// One bar for each day, or for each week when there are many.
function chart(days) {
  const size = days.length > 100 ? 7 : 1;
  const groups = [];
  for (let end = days.length; end > 0; end -= size) groups.unshift(days.slice(Math.max(0, end - size), end));
  const bars = groups.map((group) => ({ from: group[0], value: Math.round((total(group, 'day') / group.length) * 10) / 10 }));
  const most = Math.max(1, ...bars.map((b) => b.value));
  const readout = el('p', 'soft');
  const rest = () => (readout.textContent = `Highest: ${most}. Point at a bar for its number.`);
  if (bars.some((b) => b.value)) rest(); else readout.textContent = 'Nothing counted in this period yet.';
  const plot = el('div', 'bars', ...bars.map(({ from, value }) => {
    const bar = el('div', 'bar', el('span', ''));
    bar.firstChild.style.height = (value / most) * 100 + '%';
    bar.onpointerenter = () => (readout.textContent = `${size > 1 ? 'Week from ' : ''}${from}: ${value} ${size > 1 ? 'devices a day' : value === 1 ? 'device' : 'devices'}`);
    bar.onpointerleave = rest;
    return bar;
  }));
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', 'Devices for each day. The same numbers are in the table below.');
  return el('section', 'card part', el('h2', '', size > 1 ? 'Devices a day, by week' : 'Devices for each day'), readout, plot,
    el('p', 'soft ends', el('span', '', bars[0].from), el('span', '', bars.at(-1).from)),
    el('details', '', el('summary', '', 'As a table'), table([size > 1 ? 'Week from' : 'Day', 'Devices'], bars.map((b) => [b.from, String(b.value)]).reverse())));
}

function draw() {
  const days = lastDays(show.days);
  const now = new Date();
  const thisMonth = lastDays(31).filter((day) => day.startsWith(isoDay(0).slice(0, 7)));
  const thisWeek = lastDays((now.getUTCDay() + 6) % 7 + 1);
  const choose = (name, options) => el('div', 'segments', ...Object.entries(options).map(([value, label]) => button(label, String(show[name]) === value, () => {
    const more = name === 'days' && Number(value) > Math.max(31, show.days);
    show[name] = name === 'days' ? Number(value) : value;
    if (more) open(); else draw();
  })));

  const seen = new Set();
  const row = (e, title) => { seen.add(e.id); return [title, String(total(days, 'open.' + e.id)), String(total(days, 'done.' + e.id))]; };
  const parts = subjects.filter((s) => s.steps.length).map((subject) => {
    const rows = subject.steps.flatMap((step) => [...step.items, ...step.groups.flatMap((g) => g.items)].map((e) => row(e, `${step.title}: ${titleOf(e)} (${e.id})`)));
    const used = rows.filter(([, opened, done]) => opened !== '0' || done !== '0');
    return el('section', 'card part', el('h2', '', subject.title), used.length ? table(['', 'Opened', 'Finished'], used) : '',
      used.length < rows.length ? el('p', 'soft', `Not opened in this period: ${rows.length - used.length} of ${rows.length}.`) : '');
  });
  // Whatever else was counted, so that nothing new is missed.
  const known = /^(day|week|month|new|on\..*|as\.app|with\.sync)$/;
  const other = new Set(days.flatMap((day) => Object.keys(report.days[day] ?? {})).filter((name) => name.startsWith(show.channel + '.')).map((name) => name.slice(show.channel.length + 1))
    .filter((name) => !known.test(name) && !seen.has(name.replace(/^(open|done)\./, ''))));
  const kinds = { 'on.computer': 'Computer', 'on.phone': 'Phone', 'on.tablet': 'Tablet', 'as.app': 'Installed as an app', 'with.sync': 'With sync' };

  const states = {
    off: 'This device is not counted.',
    waiting: "This device has something to send that hasn't arrived yet. It tries again when you open a page of the app.",
    counted: 'This device was counted today.',
    no: "This device hasn't been counted today. That happens when you open a page of the app, not this one.",
  };
  const mine = el('input');
  mine.type = 'checkbox';
  mine.checked = !isCounting();
  mine.onchange = () => { setCounting(!mine.checked); draw(); };

  $('#stats').replaceChildren(
    el('h1', '', 'Counts'),
    el('p', 'soft', 'Devices, not people: someone with a Mac and a phone counts twice. Each thing counts once a day for each device.'),
    el('div', 'filters', choose('channel', { alpha: 'Alpha', beta: 'Beta', live: 'Main' }), choose('days', PERIODS)),
    el('div', 'tiles', tile('Today', read(isoDay(0), 'day'), 'devices'), tile('This week', total(thisWeek, 'week'), 'devices, since Monday'),
      tile('This month', total(thisMonth, 'month'), 'devices'), tile('New', total(days, 'new'), 'devices, ' + PERIODS[show.days].toLowerCase())),
    chart(days),
    el('section', 'card part', el('h2', '', 'How they use it'), table(['', 'Device days'], Object.entries(kinds).map(([name, label]) => [label, String(total(days, name))]))),
    ...parts,
    other.size ? el('section', 'card part', el('h2', '', 'Other'), table(['', 'Times'], [...other].sort().map((name) => [name, String(total(days, name))]))) : '',
    el('section', 'card part', el('h2', '', 'Messages'), ...(report.messages.length ? report.messages.map((m) => el('div', 'letter',
      el('p', 'soft', `${m.at.slice(0, 16).replace('T', ' ')} UTC · ${m.email || 'no address'} · ${m.about}`), el('p', '', m.message))) : [el('p', 'soft', 'None.')])),
    Object.keys(report.errors).length ? el('section', 'card part', el('h2', '', 'Errors on the server'), table(['Day', 'What', 'Times'],
      Object.entries(report.errors).reverse().flatMap(([day, all]) => Object.entries(all).map(([what, n]) => [day, what, String(n)])))) : '',
    el('p', '', el('label', '', mine, "Don't count this device")), el('p', 'soft', states[countState()]),
    el('p', '', button('Forget the key on this device', null, () => { localStorage.removeItem(KEY); askKey(); })),
  );
}

open();
