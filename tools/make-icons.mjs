// Draws the app icons in icons/ from icon.svg. Needs `npm install` and Chrome:
//
//     node tools/make-icons.mjs

import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const svg = readFileSync(new URL('../icon.svg', import.meta.url), 'utf8');
// iPhones and Android cut the corners themselves, sometimes to a circle, so there the drawing is smaller.
const full = svg.replace(/ rx="\d+"/, '').replace('scale(.82)', 'scale(.72)');
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const page = await browser.newPage();
for (const [name, size, art] of [['180', 180, full], ['192', 192, svg], ['512', 512, svg], ['512-full', 512, full]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${art}`);
  await page.screenshot({ path: new URL(`../icons/${name}.png`, import.meta.url).pathname, omitBackground: true });
}
await browser.close();
