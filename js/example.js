// A short piece of music on a card, with a play button. Used in lessons and in quizzes.

import { $$, el, store } from './page.js';
import { ui, t } from './content.js';
import { note, interval } from './music.js';
import { bestClef, leapMark } from './melody.js';
import { motion } from './species1.js';
import { slotsOf, isTie } from './shorter.js';
import { slotsFrom, tiesOf } from './rhythm.js';
import { namesOf, rowsOf, tracksOf } from './trio.js';
import * as imitation from './imitation.js';
import * as harmony from './harmony.js';
import { withSwap, swapPicture } from './swap.js';
import { Score } from './score.js';
import { playNotes, silence, loadChosen, chooseSound, joinTies, quarters } from './sound.js';

const settings = { sound: 'piano', bpm: 86, ...store.get('settings', {}) };
let stop = () => {};
export const stopExample = () => stop();

// The speed and the sound are the same everywhere, also in the exercises.
let replay = () => {};
function speedControl(hymn) {
  const text = () => t('bpm', { bpm: quarters(settings.bpm, hymn) });
  const slider = Object.assign(el('input'), { type: 'range', min: 40, max: 160, step: 2, value: settings.bpm });
  slider.setAttribute('aria-label', t('tempo'));
  slider.oninput = () => {
    settings.bpm = Number(slider.value);
    $$('.tempo').forEach((other) => {
      other.firstChild.value = settings.bpm;
      other.show();
    });
  };
  slider.onchange = () => {
    store.set('settings', { ...store.get('settings', {}), bpm: settings.bpm });
    replay();
  };
  const label = el('label', 'tempo', slider, el('output'));
  label.show = () => {
    label.lastChild.textContent = text();
    slider.setAttribute('aria-valuetext', text());
  };
  label.show();
  return label;
}
function soundControl() {
  const list = el('select', 'sound', ...['piano', 'organ', 'harpsichord', 'recorder'].map((name) => new Option(ui[name], name)));
  list.setAttribute('aria-label', ui.sound);
  list.value = settings.sound;
  list.onchange = async () => {
    const worked = await chooseSound(settings, list.value);
    $$('select.sound').forEach((other) => (other.value = settings.sound));
    if (worked) store.set('settings', { ...store.get('settings', {}), sound: settings.sound });
  };
  return list;
}

// notes: the line. cantus: the given one, if there are two. below: the line is the lower voice. bars: the ones to show in red.
// labels: names for the intervals and arrows, on by default. side: what stands under the play button.
// voices: three or four lines in place of notes and cantus, as in js/trio.js. wrong: the ones that are red in those bars.
// trio, moving: the species, and the voice with more than one note in a bar.
// divided: the rhythm of other voices that don't only have whole notes. held: the ones of them that hold notes over the bar line.
// In imitation the voices are written as in js/imitation.js. part: a few bars from the middle or the end, without the copy.
// fugue: its theme and answer, and for a round what js/fugue.js wants to know. final: the last note of the mode.
// With figures it is a line of a chorale, as in js/harmony.js: voices, figures, key, time and upbeat.
// only: ["first", "fourth"] for the tune and the bass by themselves.
// struck: the notes that are played again where the rhythm would hold them, counted from 1.
// swap: the line also stands on the other side of the cantus, an octave away, and a button plays that version. "swapBars" has the notes that are red there.
// Returns { node, draw, play, controls }. Call draw() once the node is on the page.
// The play button starts at the beginning. A click on a bar chooses it, and the triangle above it plays from there. The speed and the sound appear once you use the example.
export function makeExample({ notes, slots, rhythm, start, struck = [], signature = 0, cantus = null, below = false, bars = [], labels = true, side = null, voices, wrong, trio: species, moving, divided, held = [], leads, part, fugue, final, figures, key, time, upbeat, only, swap, swapBars = [] }) {
  const hymn = figures && harmony.makeExercise({ voices, figures, key, time, upbeat, signature, write: only ?? Object.keys(voices), only, part, whole: true });
  const pair = typeof voices?.upper === 'string' && imitation.makeExercise({ voices, leads, signature, part, whole: true, ...(fugue && { fugue }), ...(final && { final }) });
  const names = voices && namesOf(voices), three = pair || hymn ? (pair || hymn).voices : names?.map((name) => voices[name].map(note));
  const { tracks, moving: h } = pair || hymn ? pair || hymn : three ? tracksOf({ voices, trio: species, moving, rhythm, start, divided }) : {};
  const line = pair || hymn ? (pair || hymn).answer : three ? three.flat() : notes.map((n) => n && note(n)), given = cantus && cantus.map(note);
  const box = el('div', 'example-score');
  const button = el('button', '', '▶');
  button.setAttribute('aria-label', ui.play);
  // Two or four notes against one: slots is 2 or 4, or "rest" when a line in halves comes in after a rest.
  // "held" is the same as "rest", and there the same note again after a bar line is held over.
  // With a rhythm each note has its own length: see js/rhythm.js. start: 0 when it doesn't come in after a rest.
  const places = hymn ? hymn.slots : rhythm && !three ? slotsFrom(rhythm, start) : slots ? slotsOf(cantus.length, slots === 'rest' || slots === 'held', slots === 4 ? 4 : 2) : three ? tracks.flatMap((slots, voice) => slots.map((slot) => ({ ...slot, voice }))) : line.map((_, bar) => ({ bar, at: 0, length: 1 }));
  const under = (i) => given[places[i].bar];
  const ties = hymn ? places.map((s) => Boolean(s.tied)) : pair ? line.map((_, i) => imitation.isHeld(pair, line, i)) : rhythm ? tiesOf(places, line).map((tie, i) => tie && !struck.includes(i + 1) && (!three || places[i].voice === h || held.includes(names[places[i].voice]))) : line.map((_, i) => (slots === 'held' || (three && places[i].voice === h && places[i].bar > 0)) && isTie(places, line, i));
  const labelOf = (i, n) => {
    const iv = interval(under(i), n);
    return (places[i].at || ties[i]) && iv.kind === 'dissonant' && !bars.includes(i + 1) ? { ...iv, kind: 'passing' } : iv;
  };
  const all = line.filter(Boolean), steps = all.map((n) => n.step);
  // In imitation only the notes of the mistake are red, not the whole bar.
  const numberOf = (bar) => bar + (hymn?.begin ? 0 : 1); // an upbeat is bar 0
  const faults = (pair || hymn) && ['mistakes', 'weak'].flatMap((level) => (pair ? imitation : harmony).check(pair || hymn, line)[level]).filter((m) => bars.includes(numberOf(places[m.bar].bar)));
  const bad = (i) => pair || hymn ? faults.some((m) => m.places.includes(i)) : bars.includes(places[i].bar + 1) && (wrong ?? names).includes(names[places[i].voice]);
  // The notes that sound together at this moment.
  const chordAt = (bar, at) => three.map((each, v) => each[tracks[v].findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at))] ?? null);
  const copy = pair && (fugue || !part) ? imitation.copied(pair, line).own : []; // the melody that both voices have
  const trio = hymn ? {
    staves: three.flatMap((each, k) => {
      if (!each.length) return [];
      const heights = each.map((n) => n.step);
      return { notes: each, slots: tracks[k], clef: bestClef(each), low: Math.min(...heights), high: Math.max(...heights), from: hymn.starts[k] };
    }),
    clock: hymn, figures: hymn.figured, pause: !part, rows: [], moves: [], cantus: hymn.cantus,
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : '')),
  } : pair ? {
    staves: three.map((each, k) => {
      const notes = each.filter(Boolean), heights = notes.map((n) => n.step);
      return { notes: each, slots: tracks[k], clef: bestClef(notes), low: Math.min(...heights), high: Math.max(...heights), from: pair.starts[k] };
    }),
    rows: labels ? imitation.rowsOf(pair, line, (cell) => faults.some((m) => m.interval && cell === places[m.bar].bar * 8 + places[m.bar].at * 8)) : [],
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : copy.includes(i) ? 'copy' : '')),
    cantus: pair.cantus, moves: [],
  } : three && {
    staves: three.map((each, k) => {
      const heights = each.map((n) => n.step);
      return { notes: each, slots: tracks[k], clef: bestClef(each), low: Math.min(...heights), high: Math.max(...heights), from: places.findIndex((s) => s.voice === k) };
    }),
    rows: labels ? rowsOf(tracks, h, chordAt, (voice, bar) => bars.includes(bar + 1) && [names.at(-1), names[voice]].every((name) => (wrong ?? names).includes(name)), (voice, bar) => bars.includes(bar + 1)) : [],
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : '')),
    cantus: three.at(-1), moves: [], // these staves have no names of leaps
  };
  const both = swap && withSwap({ swap, above: !below, cantus: given, range: [all.toSorted((a, b) => a.step - b.step)[0].name, all.toSorted((a, b) => b.step - a.step)[0].name] });
  const turned = both && el('button', '', t('swapped')); // hear the swapped version
  const picture = both && swapPicture(both, {
    line, slots: places, ties, usual: all, close: true, own: { clef: bestClef(all), low: Math.min(...steps), high: Math.max(...steps) },
    labelOf: (i, n) => {
      const iv = interval(under(i), n), here = n === line[i] ? bars : swapBars;
      return (places[i].at || ties[i]) && iv.kind === 'dissonant' && !here.includes(i + 1) ? { ...iv, kind: 'passing' } : iv;
    },
    wrong: (i) => swapBars.includes(i + 1),
  });
  if (turned) {
    turned.setAttribute('aria-pressed', false);
    turned.onclick = () => { turned.setAttribute('aria-pressed', turned.getAttribute('aria-pressed') === 'false'); replay(); };
  }
  const score = new Score(box);
  let playing = null, chosen = null; // places in the line
  const controls = el('div', 'controls', speedControl(hymn), soundControl());
  controls.hidden = true;
  // The mark that moves along follows the voice with the most notes.
  const timeOf = (slot) => (hymn ? harmony.timeOf(hymn, slot) : slot.bar + slot.at);
  const startOf = (i) => timeOf(places[i]);
  const lead = pair || hymn ? [...places.keys()].sort((a, b) => startOf(a) - startOf(b)).filter((i, k, all) => !k || startOf(i) > startOf(all[k - 1])) : places.flatMap(({ voice }, i) => (three && voice !== Math.max(h, 0) ? [] : i));
  const firstOf = (bar) => lead.find((i) => places[i].bar === bar);

  const draw = () => score.draw({
    line, cantus: given, signature, slots: places, ties, mixed: Boolean(rhythm || pair), tight: Boolean(fugue?.alone),
    range: [all[steps.indexOf(Math.min(...steps))], all[steps.indexOf(Math.max(...steps))]],
    above: !below,
    clefs: { line: bestClef(all), cantus: given && bestClef(given) },
    playing, fit: true, selected: playing === null ? chosen : null, wholeBar: true,
    playLabel: chosen === null ? '' : t(numberOf(places[chosen].bar) ? 'playHere' : 'playUpbeat', { bar: numberOf(places[chosen].bar) }),
    noteClass: line.map((_, i) => (bars.includes(i + 1) ? 'wrong' : '')),
    labels: line.map((n, i) => (given && labels && n ? labelOf(i, n) : null)),
    motions: line.map((n, i) => (given && labels && n && line[i - 1] && !places[i].at ? {
      [below ? 'lower' : 'upper']: Math.sign(n.midi - line[i - 1].midi),
      [below ? 'upper' : 'lower']: Math.sign(under(i).midi - under(i - 1).midi),
      wrong: bars.includes(i + 1) && ['similar', 'parallel'].includes(motion(under(i - 1), under(i), line[i - 1], n)) && interval(under(i), n).kind === 'perfect',
    } : null)),
    moves: line.map((n, i) => (!given && !three && labels && n && line[i - 1] && Math.abs(n.step - line[i - 1].step) > 1
      ? { label: interval(line[i - 1], n).label, kind: leapMark(line[i - 1], n)?.level === 'mistake' ? 'wrong' : '' } : null)),
    ...trio,
    ...picture,
  });

  // from: the bar to begin with, counted from 0.
  async function play(from = 0) {
    stop();
    controls.hidden = false;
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
      stop = replay = () => {};
    };
    replay = () => play(places[playing].bar);
    playing = firstOf(from);
    button.textContent = '■';
    button.setAttribute('aria-label', ui.stop);
    draw();
    try { await loadChosen(settings); } catch { return mine(); }
    if (stopped) return;
    const length = 240 / quarters(settings.bpm, hymn); // of a whole note
    const sung = turned?.getAttribute('aria-pressed') === 'true' ? line.map(both.move) : line;
    const begin = hymn ? Math.max(hymn.begin, from * hymn.span) : from;
    const sounds = [
      // A note that is held into the first bar begins there.
      ...joinTies(sung.map((n, i) => (!n || places[i].bar < from ? null : { midi: n.midi, at: (startOf(i) - begin) * length, length: places[i].length * length })), ties.map((tie, i) => tie && places[i - 1].bar >= from)),
      ...(given ?? []).map((n, bar) => ({ midi: n.midi, at: (bar - from) * length, length })).slice(from),
    ];
    playNotes(settings.sound, sounds).catch(mine);
    lead.filter((i) => places[i].bar >= from).forEach((i) => timers.push(setTimeout(() => { playing = i; draw(); score.center(i); }, (startOf(i) - begin) * length * 1000)));
    timers.push(setTimeout(mine, ((hymn ? hymn.end : places.at(-1).bar + 1) - begin) * length * 1000));
  }
  button.onclick = () => (playing === null ? play() : stop());

  function choose(bar) {
    stop();
    chosen = firstOf(bar);
    controls.hidden = false;
    draw();
  }
  const playHere = () => play(places[chosen].bar);
  box.onclick = (event) => (event.target.closest('.play-here') ? playHere() : choose(score.barAt(event)));
  box.tabIndex = 0;
  box.onkeydown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      const bar = chosen === null ? 0 : places[chosen].bar + step;
      if (firstOf(bar) === undefined) return;
      choose(bar);
      score.center(chosen);
    } else if (event.key === ' ') event.shiftKey && chosen !== null && playing === null ? playHere() : button.click();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { node: el('div', 'card example', el('div', 'example-side', button, turned, side), box, controls), draw, play, controls };
}
