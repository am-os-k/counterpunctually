// The complete translations, for whoever wants to read the originals.

import { $, loadHtml, startPage } from './page.js';
import { ui } from './content.js';

const TEXTS = ['bellermann-melody', 'fux-first-species', 'fux-second-species', 'fux-third-species', 'fux-fourth-species', 'fux-fifth-species'];
const wanted = new URLSearchParams(location.search).get('text');
await startPage(ui);
const text = await loadHtml('sources/' + (TEXTS.includes(wanted) ? wanted : TEXTS[0]));
$('#source-text').replaceChildren(...text.childNodes);
document.title = $('#source-text h1').textContent + ' · ' + ui.appName;
