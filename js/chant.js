// Chants to hear and look at: notes without bars, with the words under them, and questions that you answer by clicking a note.

import { el } from './page.js';
import { ui } from './content.js';
import { note } from './music.js';
import { settings } from './settings.js';
import { playNotes, getReady } from './sound.js';
import { play as playPiece, stopPlaying, speedControl, soundControl, showTransport, stopButton } from './player.js';
import { speedOf } from './tempo.js';

const SVG = 'http://www.w3.org/2000/svg';
const make = (tag, attributes, text) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};
// Sizes are in VexFlow's units, where two staff lines are 10 apart.
const STEP = 15, APART = 12, BAR = 18, HEIGHT = 96, TOP = 14, TOP_LINE = 38; // F5, the top line of the treble clef
const TEXT = '11px system-ui, sans-serif';

// words: the syllables of each phrase, as [text, "D4 F4"]. A text that ends in a hyphen goes on in the next one.
export function readChant(phrases) {
  const notes = [], syllables = [];
  phrases.forEach((phrase, p) => phrase.forEach(([text, names]) => {
    const places = names.split(' ').map((name) => notes.push({ ...note(name), phrase: p }) - 1);
    syllables.push({ text, places, phrase: p });
  }));
  // When each note begins, in whole notes. A phrase ends on a longer note, and a breath follows it.
  let at = 0;
  notes.forEach((n, i) => {
    const last = notes[i + 1]?.phrase !== n.phrase;
    Object.assign(n, { at, length: last ? 0.5 : 0.25 });
    at += n.length + (last ? 0.25 : 0);
  });
  return { notes, syllables, end: at };
}

// One chant: its score and the buttons that play it. onPick(place) is told which note you clicked.
export function chantCard({ phrases, signature = 0 }, onPick = () => {}, speed = speedOf('half')) {
  const { notes, syllables, end } = readChant(phrases);
  const marks = new Map(); // place -> "found" or "repeat", the answers to the question in view
  const repeats = new Set(); // notes that stay marked as sung twice
  const box = el('div', 'chant-score');
  box.tabIndex = 0;
  getReady(settings.sound);
  const button = el('button', ''), stop = stopButton(el('button', 'stop'));
  showTransport(button, stop, 'idle');
  const list = el('select', 'sound', ...['piano', 'organ', 'harpsichord', 'recorder'].map((name) => new Option(ui[name], name)));
  list.setAttribute('aria-label', ui.sound);
  const controls = el('div', 'controls', speedControl(el('label', 'tempo', Object.assign(el('input'), { type: 'range', min: 40, max: 160, step: 2 }), el('output')), speed), soundControl(list));
  controls.hidden = true;
  let playing = null, paused = null, chosen = null, at = []; // at[place] = { x, y, top }

  function draw() {
    const { Renderer, Stave } = window.VexFlow;
    if (!box.clientWidth) return;
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = TEXT;
    const head = 46 + 12 * Math.abs(signature);
    const widths = syllables.map((s) => Math.max((s.places.length - 1) * STEP + 14, pen.measureText(s.text).width + 4));
    const scale = Math.min(1.35, box.clientWidth / (head + Math.max(...widths) + 12));
    const room = box.clientWidth / scale;
    // Lines break between syllables. A phrase that doesn't fit on what is left of a line starts a new one, and a phrase that is
    // longer than a line is shared out evenly, so that no word is left by itself at the end.
    const phraseWidth = (p) => syllables.reduce((sum, s, i) => (s.phrase === p ? sum + widths[i] + APART : sum), -APART);
    const lines = [[]];
    let x = head, from = head, share = Infinity; // "from": where this phrase began on this line
    syllables.forEach((s, i) => {
      const first = !i || syllables[i - 1].phrase !== s.phrase, gap = i && first ? BAR : 0;
      let over = x + widths[i] > room - 4 || x - from + widths[i] / 2 > share;
      if (first) {
        const whole = phraseWidth(s.phrase), parts = Math.ceil(whole / (room - 4 - head));
        share = parts > 1 ? whole / parts : Infinity;
        over = x + gap + whole > room - 4;
      }
      if (lines.at(-1).length && over) {
        lines.push([]);
        x = from = head;
      }
      if (lines.at(-1).length) x += gap;
      if (first) from = x;
      lines.at(-1).push({ ...s, x, width: widths[i], barBefore: gap && lines.at(-1).length });
      x += widths[i] + APART;
    });

    box.innerHTML = '<div></div>';
    const renderer = new Renderer(box.firstChild, Renderer.Backends.SVG);
    const width = lines.length > 1 ? room : x;
    renderer.resize(width * scale, lines.length * HEIGHT * scale);
    const context = renderer.getContext();
    context.scale(scale, scale);
    const svg = box.querySelector('svg');
    svg.setAttribute('aria-hidden', 'true');
    const colours = getComputedStyle(document.documentElement);
    const ink = colours.getPropertyValue('--ink').trim(), grey = colours.getPropertyValue('--staff').trim();
    const back = make('g', {});
    svg.prepend(back);
    at = [];
    lines.forEach((line, k) => {
      const top = k * HEIGHT, staffTop = top + TOP + 6;
      const stave = new Stave(1, staffTop - 40, width - 2);
      stave.setStyle({ strokeStyle: grey, fillStyle: ink });
      stave.addClef('treble');
      if (signature) stave.addKeySignature(signature < 0 ? 'F' : 'G');
      stave.setEndBarType(k === lines.length - 1 ? 3 : 1);
      stave.setContext(context).draw();
      for (const s of line) {
        if (s.barBefore) svg.append(make('path', { d: `M${s.x - (APART + BAR) / 2} ${staffTop} v40`, class: 'chant-bar' }));
        s.places.forEach((place, n) => {
          const found = { x: s.x + 6 + n * STEP, y: staffTop + (TOP_LINE - notes[place].step) * 5, top };
          at[place] = found;
          const kind = place === playing || (playing === null && place === paused) ? 'playing' : marks.get(place) ?? (repeats.has(place) ? 'repeat' : '');
          if (found.y >= staffTop + 50) svg.append(make('path', { d: `M${found.x - 8} ${staffTop + 50} h16`, class: 'chant-ledger' }));
          svg.append(make('ellipse', { cx: found.x, cy: found.y, rx: 5.6, ry: 4.3, class: 'chant-head ' + kind, transform: `rotate(-20 ${found.x} ${found.y})` }));
          if (kind === 'playing') back.append(make('rect', { x: found.x - STEP / 2, y: top + 10, width: STEP, height: HEIGHT - 30, rx: 4, class: 'playing-bar' }));
          if (place === chosen) back.append(make('rect', { x: found.x - STEP / 2, y: top + 10, width: STEP, height: HEIGHT - 30, rx: 4, class: 'selected-note' }));
        });
        svg.append(make('text', { x: s.x, y: top + HEIGHT - 6, class: 'label chant-word' }, s.text));
      }
    });
    if (chosen !== null && playing === null) {
      const { x: cx, top } = at[chosen];
      const g = make('g', { class: 'play-here', role: 'button', 'aria-label': ui.play });
      g.append(make('rect', { x: cx - 18, y: top - 2, width: 36, height: 22 }), make('path', { d: `M${cx - 3} ${top + 4} l8 4.8 l-8 4.8 Z` }));
      svg.append(g);
    }
    at.scale = scale;
  }

  function play(place = 0) {
    stopPlaying();
    paused = null;
    let now = place;
    controls.hidden = false;
    playing = place;
    showTransport(button, stop, 'playing');
    draw();
    const from = notes[place].at;
    pause = () => {
      stopPlaying();
      paused = now;
      showTransport(button, stop, 'paused');
      draw();
    };
    return playPiece({
      speed,
      notes: () => notes.slice(place).map((n) => ({ midi: n.midi, at: n.at - from, length: n.length })),
      steps: notes.slice(place).map((n, i) => ({ place: place + i, at: n.at - from })),
      show(i) { playing = now = i; draw(); },
      end: end - from,
      again: () => play(now),
      stopped() {
        playing = null;
        showTransport(button, stop, 'idle');
        if (box.isConnected) draw();
      },
    });
  }
  let pause;
  button.onclick = () => (playing !== null ? pause() : play(paused ?? 0));
  stop.onclick = () => {
    stopPlaying();
    paused = null;
    showTransport(button, stop, 'idle');
    draw();
  };

  function choose(place) {
    stopPlaying();
    paused = null;
    showTransport(button, stop, 'idle');
    chosen = place;
    controls.hidden = false;
    playNotes(settings.sound, [{ midi: notes[place].midi, at: 0, length: 1.3 }]).catch(() => {});
    onPick(place);
    draw();
  }
  box.onclick = (event) => {
    if (event.target.closest('.play-here')) return play(chosen);
    const svg = box.querySelector('svg'), from = svg.getBoundingClientRect();
    const x = (event.clientX - from.left) / at.scale, y = (event.clientY - from.top) / at.scale;
    // The nearest note in the line that was clicked. Its word counts as well.
    const near = at.map((p, place) => ({ place, far: Math.abs(p.x - x), line: y >= p.top && y < p.top + HEIGHT }))
      .filter((p) => p.line && p.far < 22).sort((a, b) => a.far - b.far)[0];
    if (near) choose(near.place);
  };
  box.onkeydown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) {
      const next = chosen === null ? 0 : chosen + step;
      if (!notes[next]) return;
      // Arrows only move and sound. Enter gives the note as your answer.
      stopPlaying();
      chosen = next;
      controls.hidden = false;
      playNotes(settings.sound, [{ midi: notes[next].midi, at: 0, length: 1.3 }]).catch(() => {});
      draw();
    } else if (event.key === 'Enter' && chosen !== null) choose(chosen);
    else if (event.key === ' ') button.click();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return {
    node: el('div', 'card chant', el('div', 'chant-buttons', el('span', 'playpair', button, stop), controls), box),
    notes,
    draw,
    mark(places, kind) { places.forEach((place) => (kind === 'repeat' ? repeats.add(place) : marks.set(place, kind))); draw(); },
    clear() { marks.clear(); chosen = null; draw(); },
  };
}
