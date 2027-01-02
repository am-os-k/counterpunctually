// A short piece of music on a card, with a play button. Used in lessons and in quizzes.

import { el } from './page.js';
import { ui, t } from './content.js';
import { note, interval } from './music.js';
import { bestClef, leapMark } from './melody.js';
import { motion, sameWay } from './species1.js';
import { slotsOf, isTie } from './shorter.js';
import { slotsFrom, tiesOf } from './rhythm.js';
import { namesOf, rowsOf, tracksOf } from './trio.js';
import * as imitation from './imitation.js';
import * as harmony from './harmony.js';
import * as pieces from './pieces.js';
import { withSwap, swapPicture } from './swap.js';
import { Score, clefIn, stepAs } from './score.js';
import { notesFrom, newPlaces, markAt, playNotes, getReady } from './sound.js';
import { settings } from './settings.js';
import { speedOf, groupOf } from './tempo.js';
import { play as playPiece, playAgain, stopPlaying, speedControl, soundControl, showTransport, stopButton } from './player.js';

// The speed and the sound are the same everywhere, also in the exercises.
const newSpeed = (speed) => speedControl(el('label', 'tempo', Object.assign(el('input'), { type: 'range', min: 40, max: 160, step: 2 }), el('output')), speed);
function newSounds() {
  const list = el('select', 'sound', ...['piano', 'organ', 'harpsichord', 'recorder'].map((name) => new Option(ui[name], name)));
  list.setAttribute('aria-label', ui.sound);
  return soundControl(list);
}

// notes: the line. cantus: the given one, if there are two. below: the line is the lower voice. bars: the ones to show in red.
// labels: names for the intervals and arrows, on by default. side: what stands under the play button.
// voices: three or four lines in place of notes and cantus, as in js/trio.js. wrong: the ones that are red in those bars.
// trio, moving: the species, and the voice with more than one note in a bar.
// divided: the rhythm of other voices that don't only have whole notes. held: the ones of them that hold notes over the bar line.
// In imitation the voices are written as in js/imitation.js. part: a few bars from the middle or the end, without the copy.
// With three or four of them: { upper, middle, lower } or { first, second, third, fourth }.
// canon: { free } when the voices are a canon, see js/canon.js.
// fugue: its theme and answer, and for a round what js/fugue.js wants to know. final: the last note of the mode.
// With figures it is a line of a chorale, as in js/harmony.js: voices, figures, key, time and upbeat.
// only: ["first", "fourth"] for the tune and the bass by themselves.
// tied: for each place whether its note is held over from the one before, when the rhythm alone doesn't say it.
// struck: the notes that are played again where the rhythm would hold them, counted from 1.
// swap: the line also stands on the other side of the cantus, an octave away, and a button plays that version. "swapBars" has the notes that are red there.
// imitated: an imitation of your own as js/work-picture.js makes it, in place of the voices.
// firstBar: the number of the first bar, for a passage from the middle of a piece.
// uncounted: 1 when that piece starts with an upbeat, which is a bar in the notes but has no number.
// onPick(moment): told where you clicked, for a question about the music. In imitation, answer(moments) then colours the notes that begin or are held over there and shows the intervals.
// With voices written as in js/pieces.js it is real music for three or more free voices. There answer(moments, voices) colours those voices
// only, a list for each moment, and shows the intervals at that moment. asked: such a passage has room for them from the start. clefs: those of the whole piece, for a passage. turns: { second: { 9: "treble" } }, the bars where a voice changes its clef.
// colour(spans) marks a melody that comes back, as in placesIn of js/pieces.js. clear() takes the colours away again.
// listen: a word beside the triangle, for a question by ear. transport (play, pause and stop) can then stand elsewhere.
// Returns { node, draw, play, toggle, transport, controls, answer, clear, score, clefs }. Call draw() once the node is on the page.
// The play button starts at the beginning. A click on a note lets you hear all voices at that moment, and the triangle above it plays from there. The speed and the sound appear once you use the example.
export function makeExample({ notes, slots, rhythm, start, tied, struck = [], signature = 0, cantus = null, below = false, bars = [], labels = true, side = null, voices, wrong, trio: species, moving, divided, held = [], leads, part, canon, fugue, final, figures, key, time, upbeat, only, swap, swapBars = [], firstBar = 1, uncounted = 0, imitated, asked, excerpt, clefs, turns, pickVoices = null, speed: own, listen = '', onPick = () => {} }) {
  const hymn = figures && harmony.makeExercise({ voices, figures, key, time, upbeat, signature, write: only ?? Object.keys(voices), only, part, whole: true });
  const pair = imitated ?? (!figures && voices && typeof Object.values(voices)[0] === 'string' && (voices.upper !== undefined || fugue) && imitation.makeExercise({ voices, leads, signature, part, excerpt, whole: true, ...(canon && { canon: { loose: true, ...canon } }), ...(fugue && { fugue }), ...(final && { final }) }));
  const piece = !pair && typeof voices?.first === 'string' && !hymn && pieces.readPiece(voices);
  const free = pair || hymn || piece; // the voices have a rhythm of their own
  const names = piece ? piece.names : voices && namesOf(voices), three = free ? free.voices : names?.map((name) => voices[name].map((n) => n && note(n)));
  const { tracks, moving: h } = free ? free : three ? tracksOf({ voices, trio: species, moving, rhythm, start, divided }) : {};
  const line = free ? free.answer : three ? three.flat() : notes.map((n) => n && note(n)), given = cantus && cantus.map(note);
  const box = el('div', 'example-score');
  getReady(settings.sound);
  const button = el('button', listen ? 'main listen' : ''), stop = stopButton(el('button', 'stop'));
  const transport = el('span', 'playpair', button, stop);
  const showState = (state) => showTransport(button, stop, state, listen);
  showState('idle');
  // Two or four notes against one: slots is 2 or 4, or "rest" when a line in halves comes in after a rest.
  // "held" is the same as "rest", and there the same note again after a bar line is held over.
  // With a rhythm each note has its own length: see js/rhythm.js. start: 0 when it doesn't come in after a rest.
  const places = hymn || piece ? free.slots : rhythm && !three ? slotsFrom(rhythm, start) : slots ? slotsOf(cantus.length, slots === 'rest' || slots === 'held', slots === 4 ? 4 : 2) : three ? tracks.flatMap((slots, voice) => slots.map((slot) => ({ ...slot, voice }))) : line.map((_, bar) => ({ bar, at: 0, length: 1 }));
  const speed = own ?? speedOf(hymn ? 'chorale' : groupOf(places.filter((_, k) => line[k])));
  const under = (i) => given[places[i].bar];
  const ties = tied ?? (piece ? piece.ties : hymn ? places.map((s) => Boolean(s.tied)) : pair ? line.map((_, i) => imitation.isHeld(pair, line, i)) : rhythm ? tiesOf(places, line).map((tie, i) => tie && !struck.includes(i + 1) && (!three || places[i].voice === h || held.includes(names[places[i].voice]))) : line.map((_, i) => (slots === 'held' || (three && places[i].voice === h && places[i].bar > 0)) && isTie(places, line, i)));
  const labelOf = (i, n) => {
    const iv = interval(under(i), n);
    return (places[i].at || ties[i]) && iv.kind === 'dissonant' && !bars.includes(i + 1) ? { ...iv, kind: 'passing' } : iv;
  };
  const all = line.filter(Boolean), steps = all.map((n) => n.step);
  // In imitation only the notes of the mistake are red, not the whole bar.
  const pickup = piece && firstBar === 1 && piece.measures[1] < piece.measures[2] - piece.measures[1];
  const firstNumber = firstBar > 1 ? firstBar - uncounted : 1;
  const numberOf = (bar) => bar + (hymn?.begin || pickup ? 0 : firstNumber); // an upbeat is bar 0
  const faults = (pair || hymn) && ['mistakes', 'weak'].flatMap((level) => (pair ? imitation : harmony).check(pair || hymn, line)[level]).filter((m) => bars.includes(numberOf(places[m.bar].bar)));
  const bad = (i) => pair || hymn ? faults.some((m) => m.places.includes(i)) : bars.includes(places[i].bar + 1) && (wrong ?? names).includes(names[places[i].voice]);
  // The notes that sound together at this moment.
  const chordAt = (bar, at) => three.map((each, v) => each[tracks[v].findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at))] ?? null);
  const copy = pair && (fugue || canon || !part) ? imitation.copied(pair, line).own : []; // the melody that both voices have
  function pairRows() { return imitation.rowsOf(pair, line, (cell, kind, voice = 0) => faults.some((m) => m.interval && (three.length < 3 || m.voices.includes(voice)) && cell === places[m.bar].bar * 8 + places[m.bar].at * 8)); }
  // One row for each space between the staves, empty until there is an answer.
  function pieceRows(labels = [], slots = []) {
    return asked ? names.slice(1).map((_, row) => ({ slots, labels: labels.map((all) => all.find((l) => l.row === row)?.label ?? null), motions: [] })) : [];
  }
  // The bars of a passage are counted from 0 here.
  const turnsOf = (name) => turns?.[name] && Object.fromEntries(Object.entries(turns[name]).map(([bar, clef]) => [bar - firstBar, clef]).filter(([bar]) => bar > 0 && bar < piece.measures.length - 1));
  const trio = hymn ? {
    staves: three.flatMap((each, k) => {
      if (!each.length) return [];
      const heights = each.map((n) => n.step);
      return { notes: each, slots: tracks[k], clef: bestClef(each), low: Math.min(...heights), high: Math.max(...heights), from: hymn.starts[k] };
    }),
    clock: hymn, figures: hymn.figured, pause: !part, rows: [], moves: [], cantus: hymn.cantus,
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : '')),
  } : pair || piece ? {
    staves: three.map((each, k) => {
      const notes = each.filter(Boolean), clef = clefIn(firstBar, clefs?.[k] ?? bestClef(notes), turns?.[names[k]]), turn = turnsOf(names?.[k]);
      const heights = each.flatMap((n, i) => (n ? stepAs(n.step, tracks[k][i].bar, clef, turn) : []));
      return { notes: each, slots: tracks[k], clef, turns: turn, low: Math.min(...heights), high: Math.max(...heights), from: free.starts[k] };
    }),
    rows: piece ? pieceRows() : labels ? pairRows() : [], measures: piece ? piece.measures : undefined,
    noteClass: line.map((_, i) => (bad(i) ? 'wrong' : copy.includes(i) ? 'copy' : '')),
    cantus: pair ? pair.cantus : [], moves: [],
  } : three && {
    staves: three.map((each, k) => {
      const notes = each.filter(Boolean), heights = notes.map((n) => n.step); // a rest has no note
      return { notes: each, slots: tracks[k], clef: bestClef(notes), low: Math.min(...heights), high: Math.max(...heights), from: places.findIndex((s) => s.voice === k) };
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
    turned.onclick = () => { turned.setAttribute('aria-pressed', turned.getAttribute('aria-pressed') === 'false'); playAgain(); };
  }
  const score = new Score(box);
  let playing = null; // a place in the line, or the time of an opening rest
  let paused = null; // the moment of a pause: the next play goes on from there
  let pause; // of what plays now
  let chosen = null; // the moment that you clicked on: { bar, at, length }
  const controls = el('div', 'controls', newSpeed(speed), newSounds());
  controls.hidden = true;
  // The mark that moves along follows the voice with the most notes.
  const timeOf = (slot) => (piece ? pieces.timeOf(piece, slot) : hymn ? harmony.timeOf(hymn, slot) : slot.bar + slot.at);
  const startOf = (i) => timeOf(places[i]);
  const placeAt = (time) => markAt(lead, startOf, time);
  const lead = free ? newPlaces(places.length, startOf) : places.flatMap(({ voice }, i) => (three && voice !== Math.max(h, 0) ? [] : i));

  const draw = () => score.draw({
    line, cantus: given, signature, slots: places, ties, mixed: Boolean(rhythm || pair || piece), aligned: Boolean(part && (pair || piece)), firstBar: firstNumber, tight: Boolean(fugue?.alone),
    range: [all[steps.indexOf(Math.min(...steps))], all[steps.indexOf(Math.max(...steps))]],
    above: !below,
    clefs: { line: bestClef(all), cantus: given && bestClef(given) },
    playing: playing ?? (paused === null ? null : placeAt(paused)), // after a pause the mark stays
    fit: true, fitHeight: Boolean(box.style.height), moment: playing === null ? chosen : null,
    playLabel: chosen && t(chosen.at ? 'playNote' : numberOf(chosen.bar) ? 'playHere' : 'playUpbeat', { bar: numberOf(chosen.bar) }),
    noteClass: line.map((_, i) => (bars.includes(i + 1) ? 'wrong' : '')),
    labels: line.map((n, i) => (given && labels && n ? labelOf(i, n) : null)),
    motions: line.map((n, i) => (given && labels && n && line[i - 1] && !places[i].at ? {
      [below ? 'lower' : 'upper']: Math.sign(n.midi - line[i - 1].midi),
      [below ? 'upper' : 'lower']: Math.sign(under(i).midi - under(i - 1).midi),
      wrong: bars.includes(i + 1) && sameWay(motion(under(i - 1), under(i), line[i - 1], n)) && interval(under(i), n).kind === 'perfect',
    } : null)),
    moves: line.map((n, i) => (!given && !three && labels && n && line[i - 1] && Math.abs(n.step - line[i - 1].step) > 1
      ? { label: interval(line[i - 1], n).label, kind: leapMark(line[i - 1], n)?.level === 'mistake' ? 'wrong' : '' } : null)),
    ...trio,
    ...picture,
  });

  // A mistake that would be out of view is brought into view when the example is first drawn.
  let shown = false;
  const drawFirst = () => {
    draw();
    if (shown || !pair || !box.clientWidth) return;
    shown = true;
    const wrongOnes = faults.flatMap((m) => m.places);
    if (wrongOnes.length) score.reveal(places[Math.max(...wrongOnes)].bar);
  };

  // pickVoices: a name for each voice. A button each to hear it or not, and one for all of them.
  const heard = pickVoices && new Set(pickVoices.map((_, v) => v));
  const voiceButtons = pickVoices && [ui.all, ...pickVoices].map((text) => el('button', '', text));
  const showHeard = () => voiceButtons?.forEach((b, k) => b.setAttribute('aria-pressed', k ? heard.has(k - 1) : heard.size === pickVoices.length));
  voiceButtons?.forEach((b, k) => (b.onclick = () => {
    if (!k) pickVoices.forEach((_, v) => heard.add(v));
    else if (!heard.delete(k - 1)) heard.add(k - 1);
    else if (!heard.size) heard.add(k - 1); // one voice always sounds
    showHeard();
    playAgain();
  }));
  showHeard();
  const picker = voiceButtons ? el('div', 'segments example-voices', ...voiceButtons) : '';

  // Everything from a moment to the end.
  const notesOf = (from) => [
    ...notesFrom(from, turned?.getAttribute('aria-pressed') === 'true' ? line.map(both.move) : line.map((n, i) => (heard && !heard.has(places[i].voice) ? null : n)), places, ties, timeOf),
    ...notesFrom(from, given ?? [], (given ?? []).map((_, bar) => ({ bar, at: 0, length: 1 }))),
  ];

  // A piece with one voice thinned out: of that voice only the notes at these moments, each held until the next one.
  // The other voices sound as written. Returns the notes, and the places where the mark stops.
  function thinned({ voice, moments }) {
    const v = piece.names.indexOf(voice), end = piece.measures.at(-1);
    const kept = moments.map((m) => places.findIndex((s) => s.voice === v && s.bar === m.bar && s.at === m.at));
    const stops = [...kept.map(startOf), end];
    const others = notesFrom(0, line.map((n, i) => (places[i].voice === v ? null : n)), places, ties, timeOf);
    return { notes: [...others, ...kept.map((i, k) => ({ midi: line[i].midi, at: stops[k], length: stops[k + 1] - stops[k] }))], marks: kept };
  }

  // from: when to begin, in whole notes from the beginning of the first bar. thin: play it thinned out, see above.
  let thin = null;
  function play(from = hymn ? hymn.begin : 0, only = null) {
    let now = from;
    stopPlaying();
    paused = null;
    thin = only;
    const bare = only && thinned(only);
    pause = () => {
      stopPlaying();
      paused = now;
      showState('paused');
      draw();
    };
    controls.hidden = false;
    playing = placeAt(from);
    showState('playing');
    draw();
    return playPiece({
      speed,
      notes: () => (bare ? bare.notes.filter((n) => n.at + n.length > from).map((n) => ({ ...n, at: Math.max(0, n.at - from), length: n.at + n.length - Math.max(from, n.at) })) : notesOf(from)),
      steps: (bare?.marks ?? lead).filter((i) => startOf(i) >= from).map((i) => ({ place: i, at: startOf(i) - from })),
      show(i) { playing = i; now = startOf(i); if (!score.follow(i)) draw(); score.turnTo(i); },
      end: (piece ? piece.measures.at(-1) : hymn ? hymn.end : places.at(-1).bar + 1) - from,
      again: () => play(now, only),
      stopped() {
        playing = null;
        showState('idle');
        if (box.isConnected) draw();
      },
    });
  }
  button.onclick = () => (playing !== null ? pause() : play(paused ?? undefined, paused === null ? null : thin));
  stop.onclick = () => {
    stopPlaying();
    paused = null;
    showState('idle');
    draw();
  };

  // You hear what sounds at that moment in every voice, also the notes that began before it.
  // Arrows only move and sound. A click, or Enter, gives the moment as your answer.
  // voice: whose staff was clicked, in a piece of several voices.
  function choose(moment, answers = true, voice) {
    stopPlaying();
    chosen = moment;
    controls.hidden = false;
    draw();
    playNotes(settings.sound, notesOf(timeOf(chosen)).filter((n) => !n.at).map(({ midi }) => ({ midi, at: 0, length: 1.3 }))).catch(() => {});
    if (answers) onPick(voice ? { ...moment, voice } : moment);
  }
  // Takes the colours and intervals of an answer away again.
  const unanswered = trio && { classes: [...trio.noteClass], rows: trio.rows };
  function clear() {
    Object.assign(trio, { noteClass: [...unanswered.classes], rows: unanswered.rows });
    chosen = null;
    draw();
  }
  // partial: only some of what there is to find. Then the intervals of a whole passage in two voices wait.
  // fresh: for each moment the voice that comes in there, if the question is about that. Then only its note is the answer,
  // and what was already sounding is shown more quietly.
  function answer(moments, about = [], partial = false, fresh = []) {
    if (piece) {
      const found = moments.map((moment, k) => pieces.answerAt(piece, moment, about[k]));
      found.forEach(({ places }, k) => {
        for (const i of places) {
          const old = fresh[k] && ![fresh[k]].flat().includes(piece.names[piece.slots[i].voice]);
          if (!old) trio.noteClass[i] = 'found';
          else if (trio.noteClass[i] !== 'found') trio.noteClass[i] = 'given';
        }
      });
      trio.rows = pieceRows(found.map((f) => f.labels), moments.map((m) => ({ ...m, length: 0.25 })));
    } else moments.forEach(({ bar, at }, k) => places.forEach((s, i) => {
      if (s.bar !== bar || s.at !== at) return;
      if (!fresh[k] || [fresh[k]].flat().includes(Object.keys(voices ?? {})[s.voice])) trio.noteClass[i] = 'found';
      else if (trio.noteClass[i] !== 'found') trio.noteClass[i] = 'given';
    }));
    if (pair && !partial) trio.rows = pairRows();
    draw();
    score.turnToMoment({ ...(partial ? moments.at(-1) : moments[0]), length: 0.25 });
  }
  function colour(spans) {
    for (const i of pieces.placesIn(piece || pieces.readPiece(voices), spans, firstBar)) if (trio.noteClass[i] !== 'found') trio.noteClass[i] = 'copy';
    draw();
  }
  // Makes the staves small enough to stand in this height, or as large as usual where they do anyway.
  function limit(height) {
    box.style.height = '';
    draw();
    if (box.offsetHeight <= height) return;
    box.style.height = `${height}px`;
    draw();
  }
  const playHere = () => play(timeOf(chosen));
  box.onclick = (event) => (event.target.closest('.play-here') ? playHere() : choose(score.momentAt(event), true, piece || pair ? (piece?.names ?? Object.keys(voices ?? {}))[score.staffAt(event)] : undefined));
  box.tabIndex = 0;
  box.onkeydown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      const all = score.moments(), next = all[chosen ? all.findIndex((m) => timeOf(m) === timeOf(chosen)) + step : 0];
      if (!next) return;
      choose(next, false);
      score.turnToMoment(next);
    } else if (event.key === 'Enter' && chosen) choose(chosen);
    else if (event.key === ' ') event.shiftKey && chosen && playing === null ? playHere() : button.click();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  return { node: el('div', 'card example', picker, el('div', 'example-side', transport, turned, side), box, controls), draw: drawFirst, limit, play, toggle: () => button.click(), transport, controls, answer, colour, clear, speed, score, clefs: trio?.staves?.map((s) => s.clef) };
}
