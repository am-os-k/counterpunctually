// How to install the app. The part for this device comes first and is open, with this browser at the top.
// Browsers that let a page install itself get a button. Safari and Firefox don't, so there the steps have to do.

import { $, el, loadHtml, startPage } from './page.js';
import { ui } from './content.js';
import { askInstall, deviceKind, standalone } from './install.js';

const text = await loadHtml('install');
$('#install').replaceChildren(...text.childNodes);
document.title = $('#install h1').textContent + ' · ' + ui.appName;

const { system, browser } = deviceKind();
const here = system && $(`#install details[data-system=${system}]`);
if (here) {
  here.parentNode.prepend(here);
  here.open = true;
  here.querySelector('summary').append(el('span', 'soft', ' ' + ui.thisDevice));
  const mine = browser && here.querySelector(`[data-browser~=${browser}]`);
  if (mine) here.querySelector('summary').after(mine);
}

let installed = false;
function draw() {
  $('#installed').hidden = !standalone() && !installed;
  $('#installed').textContent = standalone() ? ui.isInstalled : ui.wasInstalled;
  $('#install-button').hidden = !window.installPrompt || standalone() || installed;
}
$('#install-button').onclick = async () => { installed = await askInstall(); draw(); };
addEventListener('beforeinstallprompt', draw); // the page itself has kept the event
addEventListener('appinstalled', () => { installed = true; window.installPrompt = null; draw(); });
draw();
await startPage(ui);
