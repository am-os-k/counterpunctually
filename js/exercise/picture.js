// The score of the exercise and the colours of the piano. What differs for each kind of exercise comes from the files for those kinds.

import { interval } from '../music.js';
import * as imitation from '../imitation.js';
import * as melody from '../melody.js';
import { Score } from '../score.js';
import { paintPiano, revealKey, buildPiano } from '../keyboard.js';
import { settings } from '../settings.js';
import { $, fill } from '../page.js';
import { t, ui } from '../content.js';
import {
  shownLine, places, state, blocked, openTest, finding, drill, inChorale, barOf, guided, freeVoices, isRest, shown, sideways, ex, varied, mixed,
  tied, trio, rangeAt, isEnded, wholeBar, isGiven, under, onStaff, repaired, act,
} from './open.js';
import { allowedNow, remarksOn, aboutNote, labelOf, nearby, momentHere } from './line.js';
import { placeAt } from './playing.js';
import { swapped } from './swapping.js';
import { trioPicture } from './more.js';
import { pairPicture } from './pair.js';
import { choralePicture } from './chorale.js';

export const score = new Score($('#score'));

export function drawScore() {
  buildKeys();
  const l = shownLine(), slots = places();
  const bad = state.view === 'mine' ? blocked() : null;
  const hidden = openTest() || (finding() && state.view === 'mine');
  // A blocked note can clash on its way into the next bar. Then that arrow turns red.
  const badMoves = new Set((bad ?? []).filter((m) => m.from !== undefined).map((m) => m.bar));
  // While you repair a line nothing turns red. That comes with Check answer.
  const wrong = state.view === 'draft' || finding() ? drill.found : state.view === 'mine' ? state.result?.mistakes ?? [] : [];
  const wrongBars = new Set(wrong.flatMap((m) => (m.own ?? (m.inBars || inChorale ? m.places : /^trio(Beats|ThirdLeap|Near)$/.test(m.id) ? [m.from, m.bar] : m.places ? m.places.filter((i) => barOf(i) === barOf(m.bar)) : /Beats$/.test(m.id) ? [m.from, m.bar] : m.bar))));
  const editing = state.view === 'mine' && state.playing === null;
  const showHints = guided() && settings.hints && editing && ((!l[state.selected] && !(freeVoices && isRest(state.selected))) || bad);
  const copy = freeVoices && !hidden ? imitation.copied(shown(), l) : null; // the melody that both voices have
  const hints = showHints ? allowedNow().map((n) => ({ ...n, look: remarksOn(state.selected, n).some(aboutNote) })) : [];

  score.draw({
    goesOn: !isEnded(),
    fitHeight: sideways.matches,
    signature: ex.signature,
    slots: varied ? slots : ex.slots,
    mixed,
    ties: l.map((_, i) => tied(l, i)),
    cantus: ex.cantus,
    names: staffNames(),
    line: l,
    ...(trio ? (freeVoices ? pairPicture : inChorale ? choralePicture : trioPicture)(l, hidden, bad ?? wrong, copy) : ex.swapped ? { range: rangeAt(0), ...swapped(l, hidden, bad ?? wrong) } : { range: rangeAt(0) }),
    above: ex.above,
    clefs: ex.clefs,
    selected: state.playing === null ? state.selected : null,
    moment: state.playing === null ? momentHere() : null,
    wholeBar: wholeBar(),
    playing: state.playing ?? (state.paused && placeAt(state.paused.at)), // after a pause the mark stays
    noteClass: l.map((_, i) => (wrongBars.has(i) || (bad && i === state.selected) ? 'wrong' : copy?.own.includes(i) ? 'copy' : isGiven(i) ? 'given' : '')),
    hints,
    playLabel: t((momentHere() ?? slots[state.selected]).at ? 'playNote' : barOf(state.selected) ? 'playHere' : 'playUpbeat', { bar: barOf(state.selected) }),
    labels: l.map((n, i) => (ex.cantus && !trio && n && !hidden ? labelOf(i, n) : null)),
    // One voice: name the leaps between the notes.
    moves: ex.cantus || hidden ? [] : l.map((n, i) => {
      if (!n || !l[i - 1] || Math.abs(n.step - l[i - 1].step) < 2) return null;
      const red = badMoves.has(i) || (!(drill && state.view === 'mine' && !state.result) && melody.leapMark(l[i - 1], n)?.level === 'mistake');
      return { label: interval(l[i - 1], n).label, kind: red ? 'wrong' : '' };
    }),
    motions: l.map((n, i) => {
      if (!ex.cantus || trio || hidden || !n || !l[i - 1] || slots[i].at) return null; // inside a bar the cantus lies still
      const mine = Math.sign(n.midi - l[i - 1].midi);
      const cantus = Math.sign(under(i).midi - under(i - 1).midi);
      const red = badMoves.has(i) || wrong.some((m) => m.bar === i && /(Perfect|Beats)$/.test(m.id));
      return { upper: ex.above ? mine : cantus, lower: ex.above ? cantus : mine, wrong: red };
    }),
  });

  paintPiano($('#piano'), {
    allowed: hints.map((n) => n.midi),
    look: hints.filter((n) => n.look).map((n) => n.midi),
    chosen: l[state.explain]?.midi,
    cantus: ex.cantus && under(state.selected)?.midi,
  });
  revealKey($('#piano'), (l[state.explain] ?? (trio ? nearby(state.selected) : l[state.explain - 1] ?? ex.answer?.[0] ?? (ex.melody ? ex.home : null) ?? onStaff(under(0).step + (ex.above ? 4 : -4)))).midi);
}

// In "Find the mistakes": which staff has the cantus firmus, and whose line the others have. Imitations and chorales have none.
export function staffNames() {
  if (ex.swapped) {
    const { cantus, planted, yours, swapped } = ui.staffNames;
    const line = state.view === 'fux' ? ex.answerBy : drill && !(state.view === 'mine' && repaired()) ? fill(planted, { by: ex.answerBy }) : yours;
    const names = [line, cantus, swapped].map((name) => name.split('|'));
    return ex.above ? names : names.reverse();
  }
  if (!drill || !ex.cantus || freeVoices || inChorale) return null;
  const { cantus, pupil, planted, corrected, yours, inTwoLines } = ui.staffNames;
  const master = ex.answerBy ?? 'Fux';
  const line = state.view === 'fux' ? (drill.lineBy ? corrected : master) : state.view === 'mine' && repaired() ? yours
    : drill.lineBy ? inTwoLines[drill.lineBy] ?? drill.lineBy : drill.group === 'pupil' ? pupil : fill(planted, { by: master });
  const names = trio ? ex.names.map((name, voice) => (name === ex.firmus ? cantus : ex.own.includes(voice) ? line : null)) : ex.above ? [line, cantus] : [cantus, line];
  return names.map((name) => name?.split('|'));
}

// The piano has the notes of the voice you are writing.
let keysOf = null;
function buildKeys() {
  const names = rangeAt(state.selected).map((n) => n.name);
  if (keysOf === names.join()) return;
  keysOf = names.join();
  buildPiano($('#piano'), names, (midi) => act.writeMidi(midi, false), ex.signature);
}
