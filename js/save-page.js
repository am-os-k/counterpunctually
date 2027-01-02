// "Save and sync": everything about keeping your work, on one page.

import { $, el, startPage } from './page.js';
import { ui } from './content.js';
import { showSaving } from './menu.js';

await startPage(ui);
const sync = el('section', 'card part'), progress = el('section', 'card part');
const back = el('button', 'quiet back', '← ' + ui.back);
back.onclick = () => history.back();
const inApp = history.length > 1 && document.referrer.startsWith(new URL('.', document.baseURI).href);
$('#save').replaceChildren(inApp ? back : '', el('h1', '', ui.saveAndSync), sync, progress);
showSaving(sync, progress);
sync.hidden = !sync.childNodes.length;
document.title = `${ui.saveAndSync} · ${ui.appName}`;
