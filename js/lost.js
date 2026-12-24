// Shown for an address that doesn't exist (404.html). A page that has moved is found by the last part of its address.

import { $, el, link, addressOf, pathHere, startPage } from './page.js';
import { ui, byAddress } from './content.js';

const item = byAddress(pathHere());
if (item) location.replace(addressOf(item) + location.hash);
else {
  document.documentElement.dataset.item = 'not-found';
  document.title = `${ui.notHere} · ${ui.appName}`;
  await startPage(ui);
  $('#lost').replaceChildren(el('h1', '', ui.notHere), el('p', '', ui.notHereText), el('p', '', link('./', 'button main', ui.toFirstPage)));
}
