// The browser for the tests: Chrome, or BROWSER=firefox, or BROWSER=webkit (the engine of Safari).
// Firefox and WebKit come from `npx playwright-core install --with-deps firefox webkit`.
// CHROME can point to another Chrome.

import playwright from 'playwright-core';

export const engine = process.env.BROWSER || 'chromium';

export function openBrowser() {
  if (engine !== 'chromium') return playwright[engine].launch();
  return playwright.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
}

// Firefox can't pretend to be a phone, only have a small screen that you touch.
const { isMobile, ...small } = { viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true };
export const PHONE = engine === 'firefox' ? small : { ...small, isMobile };

// Firefox and WebKit report what is cut off when you leave a page or when the app reloads itself: a file on its way, or a
// sound that is starting. Chrome doesn't, so there every file that really fails is still a problem.
const CUT_OFF = { firefox: /NetworkError when attempting to fetch|ServiceWorker intercepted the request|Navigated away from page|^(AbortError: )?The operation was aborted/, webkit: /^(TypeError: )?Load failed/ };
export const cutOff = (text) => Boolean(CUT_OFF[engine]?.test(text));
