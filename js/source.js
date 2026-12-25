// The complete translations, for whoever wants to read the originals.

import { $, loadHtml, pathHere, showsItem, startPage } from './page.js';
import { ui } from './content.js';

const TEXTS = ['bellermann-melody', 'fux-first-species', 'fux-second-species', 'fux-third-species', 'fux-fourth-species', 'fux-fifth-species', 'fux-three-voices-first-species', 'fux-three-voices-second-species', 'fux-three-voices-third-species', 'fux-three-voices-fourth-species', 'fux-three-voices-fifth-species', 'fux-four-voices-first-species', 'fux-four-voices-second-species', 'fux-four-voices-third-species', 'fux-four-voices-fourth-species', 'fux-four-voices-fifth-species'];
const wanted = new URLSearchParams(location.search).get('text') ?? pathHere().replace(/^sources\//, '');
const name = TEXTS.includes(wanted) ? wanted : TEXTS[0];
await showsItem(name, 'sources/' + name);
await startPage(ui);
const text = await loadHtml('sources/' + name);
$('#source-text').replaceChildren(...text.childNodes);
document.title = $('#source-text h1').textContent + ' · ' + ui.appName;
