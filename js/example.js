// A short piece of music on a card, with a play button. Used in lessons and in quizzes.

import { el, store } from './page.js';
import { ui } from './content.js';
import { note, interval } from './music.js';
import { bestClef, leapMark } from './melody.js';
import { motion } from './species1.js';
import { slotsOf, isTie } from './shorter.js';
import { slotsFrom, tiesOf } from './rhythm.js';
import { VOICES, rowsOf, tracksOf } from './trio.js';
import { Score } from './score.js';
import { playNotes, silence, loadInstrument, joinTies } from './sound.js';

const settings = { sound: 'piano', bpm: 86, ...store.get('settings', {}) };
let stop = () => {};
export const stopExample = () => stop();

// notes: the line. cantus: the given one, if there are two. below: the line is the lower voice. bars: the ones to show in red.
// labels: names for the intervals and arrows, on by default. side: what stands under the play button.
// voices: three lines in place of notes and cantus, as in js/trio.js. wrong: the ones that are red in those bars.
// trio, moving: the species, and the voice with more than one note in a bar.
// struck: the notes that are played again where the rhythm would hold them, counted from 1.
// Returns { node, draw, play }. Call draw() once the node is on the page.
export function makeExample({ notes, slots, rhythm, start, struck = [], signature = 0, cantus = null, below = false, bars = [], labels = true, side = null, voices, wrong = VOICES, trio: species, moving }) {
  const three = voices && VOICES.map((name) => voices[name].map(note));
  const { tracks, moving: h } = three ? tracksOf({ voices, trio: species, moving, rhythm, start }) : {};
  const line = three ? three.flat() : notes.map(note), given = cantus && cantus.map(note);
  const box = el('div', 'example-score');
  const button = el('button', '', '▶');
  button.setAttribute('aria-label', ui.play);
  // Two or four notes against one: slots is 2 or 4, or "rest" when a line in halves comes in after a rest.
  // "held" is the same as "rest", and there the same note again after a bar line is held over.
  // With a rhythm each note has its own length: see js/rhythm.js. start: 0 when it doesn't come in after a rest.
  const places = rhythm && !three ? slotsFrom(rhythm, start) : slots ? slotsOf(cantus.length, slots === 'rest' || slots === 'held', slots === 4 ? 4 : 2) : three ? tracks.flatMap((slots, voice) => slots.map((slot) => ({ ...slot, voice }))) : line.map((_, bar) => ({ bar, at: 0, length: 1 }));
  const under = (i) => given[places[i].bar];
  const ties = rhythm ? tiesOf(places, line).map((tie, i) => tie && !struck.includes(i + 1) && (!three || places[i].voice === h)) : line.map((_, i) => (slots === 'held' || (three && places[i].voice === h && places[i].bar > 0)) && isTie(places, line, i));
  const labelOf = (i, n) => {
    const iv = interval(under(i), n);
    return (places[i].at || ties[i]) && iv.kind === 'dissonant' && !bars.includes(i + 1) ? { ...iv, kind: 'passing' } : iv;
  };
  const steps = line.map((n) => n.step);
  const bad = (i) => bars.includes(places[i].bar + 1) && wrong.includes(VOICES[places[i].voice]);
  // The notes that sound together at this moment.
  const chordAt = (bar, at) => three.map((each, v) => each[tracks[v].findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at))] ?? null);
  const trio = three && {
    staves: three.map((each, k) => {
      const heights = each.map((n) => n.step);
      return { notes: each, slots: tracks[k], clef: bestClef(each), low: Math.min(...heights), high: Math.max(...heights), from: places.findIndex((s) => s.voice === k) };
    }),
    rows: labels ? rowsOf(tracks, h, chordAt, (voice, bar) => bars.includes(bar + 1) && wrong.includes('lower') && wrong.includes(VOICES[voice]), (voice, bar) => bars.includes(bar + 1)) : [],
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : '')),
    cantus: three[2], moves: [], // three staves have no names of leaps
  };
  const score = new Score(box);
  let playing = null;

  const draw = () => score.draw({
    line, cantus: given, signature, slots: places, ties, mixed: Boolean(rhythm),
    range: [line[steps.indexOf(Math.min(...steps))], line[steps.indexOf(Math.max(...steps))]],
    above: !below,
    clefs: { line: bestClef(line), cantus: given && bestClef(given) },
    playing, fit: true,
    noteClass: line.map((_, i) => (bars.includes(i + 1) ? 'wrong' : '')),
    labels: line.map((n, i) => (given && labels ? labelOf(i, n) : null)),
    motions: line.map((n, i) => (given && labels && i && !places[i].at ? {
      [below ? 'lower' : 'upper']: Math.sign(n.midi - line[i - 1].midi),
      [below ? 'upper' : 'lower']: Math.sign(under(i).midi - under(i - 1).midi),
      wrong: bars.includes(i + 1) && ['similar', 'parallel'].includes(motion(under(i - 1), under(i), line[i - 1], n)) && interval(under(i), n).kind === 'perfect',
    } : null)),
    moves: line.map((n, i) => (!given && labels && i && Math.abs(n.step - line[i - 1].step) > 1
      ? { label: interval(line[i - 1], n).label, kind: leapMark(line[i - 1], n)?.level === 'mistake' ? 'wrong' : '' } : null)),
    ...trio,
  });

  async function play() {
    stop();
    const timers = [];
    let stopped = false;
    const mine = stop = () => {
      stopped = true;
      timers.forEach(clearTimeout);
      silence();
      playing = null;
      button.textContent = '▶';
      button.setAttribute('aria-label', ui.play);
      if (box.isConnected) draw();
      stop = () => {};
    };
    playing = 0;
    button.textContent = '■';
    button.setAttribute('aria-label', ui.stop);
    draw();
    try { await loadInstrument(settings.sound); } catch { return mine(); }
    if (stopped) return;
    const length = 120 / settings.bpm;
    const sounds = [
      ...joinTies(line.map((n, i) => ({ midi: n.midi, at: (places[i].bar + places[i].at) * length, length: places[i].length * length })), ties),
      ...(given ?? []).map((n, bar) => ({ midi: n.midi, at: bar * length, length })),
    ];
    playNotes(settings.sound, sounds).catch(mine);
    // The mark that moves along follows the voice with the most notes.
    const lead = places.flatMap(({ voice }, i) => (three && voice !== Math.max(h, 0) ? [] : i));
    lead.forEach((i) => timers.push(setTimeout(() => { playing = i; draw(); score.center(i); }, (places[i].bar + places[i].at) * length * 1000)));
    timers.push(setTimeout(mine, (places.at(-1).bar + 1) * length * 1000));
  }
  button.onclick = () => (playing === null ? play() : stop());
  return { node: el('div', 'card example', el('div', 'example-side', button, side), box), draw, play };
}
