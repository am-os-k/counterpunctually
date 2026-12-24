// Installing as an app, working offline, and moving to a new version.

import { BUILD } from './build.js';

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = () => /Safari\//.test(navigator.userAgent) && !/Chrom|Firefox|FxiOS|CriOS|Edg/.test(navigator.userAgent);
const isPhone = () => /iPhone|iPad|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// Which explanation fits this browser: a name from "install" in content/en/menu.json.
export function installWay() {
  if (standalone()) return 'installed';
  if (window.installPrompt) return 'button';
  if (/iPhone|iPad/.test(navigator.userAgent) || (isPhone() && isApple())) return 'iphone';
  if (/Android/.test(navigator.userAgent)) return 'android';
  if (isApple()) return 'macSafari';
  return /Firefox/.test(navigator.userAgent) ? 'firefox' : 'other';
}

export async function askInstall() {
  const prompt = window.installPrompt;
  window.installPrompt = null; // the browser lets it be used once
  await prompt?.prompt();
}

// The bar around an installed app follows the theme.
export function colourTop() {
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
}

// Only the published version has a service worker, so on your own computer a changed file always shows.
export async function startApp() {
  if (BUILD === 'dev' || !navigator.serviceWorker) return;
  try {
    if (standalone()) navigator.storage?.persist?.(); // ask the browser not to clean up saved work
    const registration = await navigator.serviceWorker.register('sw.js');
    if (registration.waiting && navigator.serviceWorker.controller) {
      // A new version was downloaded earlier. Change over now, before you have started on this page.
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      registration.waiting.postMessage('use');
    } else registration.active?.postMessage('complete');
  } catch { /* not possible here, for example in a private window: the page works without it */ }
}
