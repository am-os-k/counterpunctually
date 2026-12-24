// Installing as an app, working offline, and moving to a new version.

import { BUILD } from './build.js';

export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// The system and the browser, by the names in content/en/install.html. Empty when we can't tell.
export function deviceKind(agent = navigator.userAgent, touch = navigator.maxTouchPoints) {
  const first = (names) => Object.keys(names).find((name) => names[name]) ?? '';
  const has = (pattern) => pattern.test(agent);
  const system = first({
    iphone: has(/iPhone|iPad|iPod/) || (has(/Macintosh/) && touch > 1), // an iPad says it is a Mac
    android: has(/Android/),
    windows: has(/Windows/),
    mac: has(/Macintosh/),
    linux: has(/CrOS|Linux|X11/),
  });
  const browser = first({
    brave: Boolean(navigator.brave),
    edge: has(/Edg/),
    firefox: has(/Firefox|FxiOS/),
    chrome: has(/Chrom|CriOS/),
    safari: has(/Safari\//),
  });
  return { system, browser };
}

export async function askInstall() {
  const prompt = window.installPrompt;
  window.installPrompt = null; // the browser lets it be used once
  await prompt?.prompt();
  return (await prompt?.userChoice)?.outcome === 'accepted';
}

// The bar around an installed app follows the theme.
export function colourTop() {
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
}

// iOS 26 and later blur the top of an installed app, unless something solid and as wide as the screen stands
// there and stays when you scroll. A strip of 12 pixels is enough; a much thinner one is not.
if (navigator.standalone) globalThis.document?.body.prepend(Object.assign(document.createElement('div'), { className: 'top-strip' }));

// Updates. The browser downloads a new version in the background. When you open the app it changes over
// by itself. While you are using it, a dot appears on More instead, and you choose the moment (js/menu.js).
let registration;
let ready = false;
let checked = Date.now(); // the browser checks by itself when a page opens

export const updateReady = () => ready;

function offerUpdate() {
  ready = true;
  dispatchEvent(new Event('cc-update'));
}

export function loadUpdate() {
  if (!registration.waiting) { location.reload(); return; } // another window has already changed over
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  registration.waiting.postMessage('use');
}

function lookForUpdate() {
  if (ready || document.hidden || Date.now() - checked < 5 * 60000) return;
  checked = Date.now();
  registration.update().catch(() => {}); // no connection: next time
}

// The first page since the app or the tab was opened.
function justOpened() {
  try {
    const first = !sessionStorage.getItem('cc.open');
    sessionStorage.setItem('cc.open', '1');
    return first;
  } catch { return true; }
}

// Only the published version has a service worker, so on your own computer a changed file always shows.
export async function startApp() {
  if (BUILD === 'dev' || !navigator.serviceWorker) return;
  try {
    const opened = justOpened();
    if (standalone()) navigator.storage?.persist?.(); // ask the browser not to clean up saved work
    registration = await navigator.serviceWorker.register('sw.js');
    if (registration.waiting && navigator.serviceWorker.controller) {
      if (opened) { loadUpdate(); return; }
      offerUpdate();
    } else registration.active?.postMessage('complete');
    const watch = (worker) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate();
    });
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    // An installed app can stay open for days, so look again when you come back to it, and now and then.
    document.addEventListener('visibilitychange', lookForUpdate);
    addEventListener('online', lookForUpdate);
    setInterval(lookForUpdate, 30 * 60000);
  } catch { /* not possible here, for example in a private window: the page works without it */ }
}
