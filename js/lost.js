// Shown for an address that doesn't exist (404.html). A page that has moved is found by the last part of its address.

import { $, el, link, addressOf, pathHere, startPage } from './page.js';
import { FOLDERS } from './build.js';
import { ui, byAddress } from './content.js';

// On the live server an address is a folder. Should it not add the "/" by itself, we do that here.
async function isFolder() {
  if (!FOLDERS || location.pathname.endsWith('/')) return false;
  try { return (await fetch(location.pathname + '/', { method: 'HEAD' })).ok; } catch { return false; }
}

// An address under beta/ belongs to the beta: the main site's page of that name is not what was asked for.
const item = pathHere().startsWith('beta/') ? undefined : byAddress(pathHere());
if (await isFolder()) location.replace(location.pathname + '/' + location.search + location.hash);
else if (item) location.replace(addressOf(item) + location.hash);
else {
  document.documentElement.dataset.item = 'not-found';
  document.title = `${ui.notHere} · ${ui.appName}`;
  await startPage(ui);
  $('#lost').replaceChildren(el('h1', '', ui.notHere), el('p', '', ui.notHereText), el('p', '', link('./', 'button main', ui.toFirstPage)));
}
