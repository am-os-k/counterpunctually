// Saves the line you look at as a file for another program.

import { fileName, toMidi, toMusicXml } from '../export.js';
import { quarters } from '../sound.js';
import { settings } from '../settings.js';
import { $, giveFile, $$ } from '../page.js';
import { stepOf, titleOf, ui, t } from '../content.js';
import { state, blocked, heard, ex, switches, chosen, inChorale, trio, shown } from './open.js';
import { score } from './picture.js';

// The line that you look at, with the voices around it, as a file for another program. See js/export.js.
export function saveAs(kind) {
  const refused = state.view === 'mine' && blocked(); // a note that can't stay isn't saved either
  // With voices that can be swapped: the cantus with the version that you hear, or with both.
  const versions = ['own', 'swapped'].filter((voice) => heard.has(voice)), saved = versions.length ? versions : ['own'];
  const staves = score.voices().map((voice, k) => ({ ...voice, notes: voice.notes.filter(({ place }) => !(refused && place === state.selected)), name: partName(k) }));
  const parts = ex.swapped ? staves.filter((_, k) => k === 1 || saved.includes(switches[k])) : staves;
  const view = state.view === 'mine' ? '' : ` (${viewName()})`;
  const { begin, end, span } = score.clock;
  const piece = {
    title: `${stepOf(chosen).subject.title}: ${titleOf(chosen)}${view}`, about: $('#source').textContent, signature: ex.signature,
    begin, end, span, bpm: quarters(settings.bpm, inChorale), sound: settings.sound, parts,
  };
  const name = [chosen.piece ? fileName(titleOf(chosen)) : chosen.mine ? chosen.id : chosen.address.replaceAll('/', '-'), { fux: 'answer', draft: 'mistakes' }[state.view], ex.swapped && saved.includes('swapped') && (saved.length > 1 ? 'both-ways' : 'swapped')].filter(Boolean).join('-');
  return giveFile(kind === 'midi' ? new File([toMidi(piece)], name + '.mid', { type: 'audio/midi' })
    : new File([toMusicXml(piece)], name + '.musicxml', { type: 'application/vnd.recordare.musicxml+xml' }));
}
const viewName = () => { const [button] = $$('#views [aria-pressed=true]'); return button.getAttribute('aria-label') ?? button.textContent; };
// Whose line staff k has, counted from the top.
function partName(k) {
  const firmus = ui.staffNames.cantus.replace('|', ' ');
  if (ex.swapped) return k === 1 ? firmus : switches[k] === 'swapped' ? t('swapped') : viewName(); // the cantus stands in the middle
  if (!trio) return ex.cantus && (k === 0) !== ex.above ? firmus : viewName();
  const name = ex.names.filter((_, voice) => shown().tracks[voice].length)[k]; // a chorale can have only the tune and the bass
  return name === ex.firmus ? firmus : t(name);
}
