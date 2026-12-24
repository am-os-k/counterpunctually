import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deviceKind } from '../js/install.js';

const SAFARI = 'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 ';
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 ';
const DEVICES = [
  [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) ${SAFARI}Mobile/15E148 Safari/604.1`, 5, 'iphone', 'safari'],
  ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15', 5, 'iphone', 'firefox'],
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI}Safari/605.1.15`, 5, 'iphone', 'safari'], // an iPad
  [`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${SAFARI}Safari/605.1.15`, 0, 'mac', 'safari'],
  ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0', 0, 'mac', 'firefox'],
  [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}Safari/537.36 Edg/140.0.0.0`, 0, 'windows', 'edge'],
  [`Mozilla/5.0 (Linux; Android 10; K) ${CHROME}Mobile Safari/537.36`, 5, 'android', 'chrome'],
  [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}Safari/537.36`, 0, 'linux', 'chrome'],
  ['something else', 0, '', ''],
];

test('the install page knows the device and the browser, and has a part for each', () => {
  const page = readFileSync(new URL('../content/en/install.html', import.meta.url), 'utf8');
  for (const [agent, touch, system, browser] of DEVICES) {
    assert.deepEqual(deviceKind(agent, touch), { system, browser }, agent);
    if (!system) continue;
    const part = page.slice(page.indexOf(`data-system="${system}"`)).split('</details>')[0];
    assert.match(part, new RegExp(`data-browser="[a-z ]*${browser}`), `${system}, ${browser}`);
  }
});
