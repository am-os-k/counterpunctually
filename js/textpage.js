// A page with text only: "About this course" and "How it works".

import { $, el, loadHtml, startPage } from './page.js';
import { countChoice } from './menu.js';
import { ui } from './content.js';

const main = $('#text');
const { name } = main.dataset;
const text = await loadHtml(name);
await startPage(ui);
// The installed app has no button of its own to go back with.
const back = el('button', 'quiet back', '← ' + ui.back);
back.onclick = () => history.back();
const inApp = history.length > 1 && document.referrer.startsWith(new URL('.', document.baseURI).href);
main.replaceChildren(inApp ? back : '', ...text.childNodes);
$('#yours')?.append(countChoice());
document.title = `${$('#text h1').textContent} · ${ui.appName}`;
if (location.hash) $(location.hash)?.scrollIntoView();
