// Anonymous counts, so that we know roughly how many people use the app and what they use.
//
// Nothing is sent that says who you are: no id, no cookie, only names like "day" or "done.fux-d-above", and the server
// (server/counts.js) keeps only how often each name came in on a day. Each name goes at most once a day from
// each device. This device remembers what it has sent, and nobody else does.
//
//   day, week, month     the first time this day, week or month: together, the number of devices
//   new                  the first time ever
//   on.phone, on.tablet, on.computer, as.app, with.sync, version.0.8.0
//   open.<id>            a page or exercise was opened      done.<id>   it was finished
//
// Exercises on a melody of your own are all counted as "mine", without its notes.
// Any new page counts by itself through its id. For anything else, call count('some-name').

import { BUILD, CHANNEL } from './build.js';
import { allEntries } from './store.js';
import { SERVER, ask, syncState } from './sync.js';

const KEY = 'cc.count'; // { day, week, month, sent: [names of today], waiting: [names], off }
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const write = (state) => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private window */ } };

const two = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const mondayOf = (d) => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));

export const canCount = () => Boolean(SERVER) && BUILD !== 'dev';
export const isCounting = () => !read().off;
// For stats.html: 'off', 'waiting' (couldn't be sent yet), 'counted' (today) or 'no'.
export function countState() {
  const { off, day, waiting = [] } = read();
  return off ? 'off' : waiting.length ? 'waiting' : day === dayOf(new Date()) ? 'counted' : 'no';
}
export const setCounting = (on) => write({ ...read(), off: !on, waiting: [] });

// Not from tests, robots, or the phone preview, which is a frame.
const isReal = () => canCount() && isCounting() && !navigator.webdriver && window.top === window && !/bot|crawl|spider|headless/i.test(navigator.userAgent);

export const withoutNotes = (name) => name.replace(/mine-([a-g]b?\d)+/, 'mine');

export function count(...names) {
  if (!isReal()) return;
  const state = read();
  const today = dayOf(new Date());
  const sent = state.day === today ? state.sent ?? [] : [];
  const fresh = names.map(withoutNotes).filter((name) => !sent.includes(name));
  if (!fresh.length) return;
  write({ ...state, day: today, sent: [...sent, ...fresh], waiting: [...(state.waiting ?? []), ...fresh].slice(-200) });
  plan();
}

let timer;
function plan() { clearTimeout(timer); timer = setTimeout(send, 3000); }

async function send() {
  clearTimeout(timer);
  const { waiting = [] } = read();
  if (!waiting.length || !isReal()) return;
  write({ ...read(), waiting: [] }); // first, so that another tab doesn't send them too
  try { await ask({ op: 'count', what: waiting.map((name) => `${CHANNEL || 'live'}.${name}`) }); } catch (error) {
    if (error.message === 'offline') write({ ...read(), waiting: [...waiting, ...(read().waiting ?? [])].slice(-200) }); // later
  }
}

function deviceKind() {
  if (!matchMedia('(pointer: coarse)').matches) return 'on.computer';
  return Math.min(screen.width, screen.height) < 600 ? 'on.phone' : 'on.tablet';
}

export function startCounting(version) {
  if (!isReal()) return;
  const now = new Date();
  const state = read();
  const names = ['day', deviceKind(), 'version.' + version];
  if (state.week !== mondayOf(now)) names.push('week');
  if (state.month !== dayOf(now).slice(0, 7)) names.push('month');
  if (!state.month && !Object.keys(allEntries()).some((key) => key.startsWith('done.'))) names.push('new');
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) names.push('as.app');
  if (syncState()) names.push('with.sync');
  const page = location.pathname.split('/').pop().replace('.html', '');
  names.push('open.' + (document.documentElement.dataset.item ?? (/^(index)?$/.test(page) ? 'home' : page)));
  count(...names);
  write({ ...read(), week: mondayOf(now), month: dayOf(now).slice(0, 7) });
  if (read().waiting?.length) plan();
  addEventListener('cc-changed', ({ detail }) => { if (detail.key.startsWith('done.') && detail.value) count(detail.key); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) send(); });
}
