// Draws the two staves with VexFlow, and adds our own labels, arrows and coloured notes.

import { inKey, keyAlter } from './music.js';

const SVG = 'http://www.w3.org/2000/svg';
// All sizes are in VexFlow's units, where two staff lines are 10 apart.
const CLEF_WIDTH = 46; // and more when there is a key signature
const KEYS = { '-3': 'Eb', '-2': 'Bb', '-1': 'F', 1: 'G', 2: 'D', 3: 'A' }; // the major key with that signature
const MIN_BAR = 58;
const DURATION = { 1: 'w', 0.75: 'hd', 0.5: 'h', 0.25: 'q', 0.125: '8' };
const TOP_LINE_STEP = { treble: 38, bass: 26 }; // F5 and A3

const make = (tag, attributes, text) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};

const vexKey = (n) => `${n.name[0].toLowerCase()}${n.name.slice(1, -1)}/${n.name.slice(-1)}`;

export class Score {
  constructor(box) {
    this.box = box;
  }

  // Without a cantus it draws one staff, with the names of the leaps (moves[]) under it.
  // picture: { fit, fitHeight, signature, cantus, line, above, clefs, selected, playing, noteClass[], labels[], motions[], hints[] }
  // slots says where each note of the line stands, when there are more notes than bars: { bar, at, length }[].
  // ties[i]: note i is the note before it, held over the bar line.
  // mixed: the notes have different lengths, which can change while you write. Then every bar has room for four and a bit.
  draw(picture) {
    const { Renderer, Stave } = window.VexFlow;
    this.picture = picture;
    this.slots = picture.slots ?? picture.line.map((_, bar) => ({ bar, at: 0, length: 1 }));
    const bars = this.slots.at(-1).bar + 1;
    this.shortest = picture.mixed ? 0.25 : Math.min(...this.slots.map((s) => s.length));
    const perBar = Math.round(1 / this.shortest);
    this.arrange();
    const signature = picture.signature ?? 0;
    this.clefWidth = CLEF_WIDTH + 11 * Math.abs(signature);
    this.scale = this.box.clientWidth < 700 ? 1.12 : !picture.cantus ? 1.4 : innerHeight < 880 ? 1.2 : 1.4; // smaller on low laptop screens
    let minBar = picture.mixed ? 148 : perBar > 2 ? 32 * perBar : perBar > 1 ? 37 * perBar : MIN_BAR;
    if (picture.fit && this.box.clientWidth >= 500) { // an example is small enough to be seen whole
      minBar = picture.mixed ? 126 : perBar > 2 ? 30 * perBar : perBar > 1 ? 32 * perBar : 46;
      this.scale = Math.min(this.scale, this.box.clientWidth / (this.clefWidth + minBar * bars + 2));
    }
    if (picture.fitHeight) { // on a phone held sideways the staves have to fit in the height that is left
      minBar = picture.mixed ? 126 : perBar > 2 ? 30 * perBar : perBar > 1 ? 32 * perBar : 40;
      const whole = this.box.clientWidth / (this.clefWidth + minBar * bars + 2); // all bars in view, if they needn't get small for it
      this.scale = Math.min(1.4, this.box.clientHeight / this.height, Math.max(1, whole));
    }
    const room = this.box.clientWidth / this.scale;
    this.bar = Math.max(minBar, (room - this.clefWidth - 2) / bars);
    const width = this.clefWidth + this.bar * bars + 2;

    const scroll = this.box.scrollLeft;
    this.box.innerHTML = '<div></div>'; // VexFlow sets a fixed width on the element it gets
    const renderer = new Renderer(this.box.firstChild, Renderer.Backends.SVG);
    renderer.resize(width * this.scale, this.height * this.scale);
    const context = renderer.getContext();
    context.scale(this.scale, this.scale);
    const svg = this.svg = this.box.querySelector('svg');
    const colours = getComputedStyle(document.documentElement);
    const ink = colours.getPropertyValue('--ink').trim();
    const lines = colours.getPropertyValue('--staff').trim();

    const back = make('g', {});
    svg.prepend(back);
    if (picture.selected != null) {
      back.append(make('rect', { ...this.marked(picture.selected, picture.wholeBar), height: this.height - 22, rx: 5, class: 'selected-bar' }));
    }
    if (picture.playing != null) {
      back.append(make('rect', { x: this.slotLeft(picture.playing), y: 16, width: this.slotWidth(picture.playing), height: this.height - 22, rx: 5, class: 'playing-bar' }));
    }

    const { lineTop, cantusTop } = this;
    for (const [top, notes, clef, own] of [[lineTop, picture.line, picture.clefs.line, true], ...(picture.cantus ? [[cantusTop, picture.cantus, picture.clefs.cantus, false]] : [])]) {
      for (let i = 0; i < bars; i++) {
        const x = i === 0 ? 1 : this.left(i);
        const stave = new Stave(x, top - 40, i === 0 ? this.bar + this.clefWidth - 1 : this.bar);
        stave.setStyle({ strokeStyle: lines, fillStyle: ink });
        if (i === 0) stave.addClef(clef);
        if (i === 0 && signature) stave.addKeySignature(KEYS[signature]);
        if (i === bars - 1) stave.setEndBarType(3);
        stave.setContext(context).draw();
        for (const [k, slot] of (own ? this.slots : [{ bar: i, at: 0, length: 1 }]).entries()) if (slot.bar === i) this.drawNote(notes[own ? k : i], { slot, k, own, stave, clef, signature, context, colours, ink });
        if (own && i === 0 && this.slots[0].at) this.drawRest({ stave, clef, context, ink });
      }
    }

    const front = make('g', {});
    svg.append(front);
    this.front = front;
    (picture.ties || []).forEach((tie, i) => tie && front.append(this.tie(i, picture.line[i].step)));
    for (let i = 0; i < bars; i++) front.append(make('text', { x: perBar > 1 ? this.left(i) + 9 : this.at({ bar: i, at: 0, length: 1 }), y: 11, class: 'label bar-number' }, i + 1));
    if (picture.selected != null) front.append(this.playHere(picture.selected, picture.playLabel));
    (picture.hints || []).forEach((n) => front.append(...this.ghost(picture.selected, n, 'hint')));
    (picture.moves || []).forEach((m, i) => m && front.append(make('text', { x: this.slotLeft(i), y: this.labelY, class: 'label move ' + m.kind }, m.label)));
    picture.labels.forEach((label, i) => {
      if (!label) return;
      if (label.kind === 'perfect') front.append(make('circle', { cx: this.middle(i), cy: this.labelY - 4, r: 10.5, class: 'ring' }));
      front.append(make('text', { x: this.middle(i), y: this.labelY, class: 'label interval ' + label.kind }, label.label));
    });
    picture.motions.forEach((m, i) => m && front.append(this.arrows(this.slotLeft(i), m)));
    this.box.scrollLeft = scroll;
  }

  drawNote(n, { slot, k, own, stave, clef, signature, context, colours, ink }) {
    if (!n) return;
    const { StaveNote, Accidental, Dot } = window.VexFlow;
    const group = context.openGroup('note ' + ((own && this.picture.noteClass[k]) || ''));
    const vexNote = new StaveNote({ keys: [vexKey(n)], duration: DURATION[slot.length], clef, autoStem: true });
    const variable = own && { wrong: '--bad', given: '--soft' }[this.picture.noteClass[k]];
    const own_colour = variable ? colours.getPropertyValue(variable).trim() : ink;
    vexNote.setStyle({ fillStyle: own_colour, strokeStyle: own_colour });
    vexNote.setLedgerLineStyle?.({ strokeStyle: ink });
    if (n.alter !== keyAlter(signature, n.step) && !(own && this.picture.ties?.[k])) vexNote.addModifier(new Accidental({ 1: '#', 0: 'n', '-1': 'b' }[n.alter]), 0);
    if (slot.length === 0.75) Dot.buildAndAttach([vexNote]);
    this.place(vexNote, stave, this.at(slot) - (slot.length === 1 ? 8.5 : 6), context);
    context.closeGroup();
  }

  // The line may come in after a half rest.
  drawRest({ stave, clef, context, ink }) {
    const rest = new window.VexFlow.StaveNote({ keys: [clef === 'bass' ? 'd/3' : 'b/4'], duration: 'hr', clef });
    rest.setStyle({ fillStyle: ink, strokeStyle: ink });
    this.place(rest, stave, this.at({ bar: 0, at: 0, length: 0.5 }) - 6, context);
  }

  // VexFlow would space the notes itself. Here each one gets its own place.
  place(vexNote, stave, x, context) {
    vexNote.setStave(stave);
    const tick = new window.VexFlow.TickContext();
    tick.addTickable(vexNote).preFormat();
    tick.setX(0);
    tick.setX(x - vexNote.getAbsoluteX());
    vexNote.setContext(context).draw();
  }

  // Works out the heights, with room for notes above and below the staff lines.
  arrange() {
    const { cantus, range, clefs, above } = this.picture;
    const own = { low: range[0].step, high: range[1].step, top: TOP_LINE_STEP[clefs.line] };
    const over = (s) => (s.high - s.top) * 5; // how far notes reach above the top line
    const under = (s) => (s.top - 8 - s.low) * 5; // and below the bottom line
    if (!cantus) {
      this.lineTop = Math.max(40, 28 + over(own));
      this.labelY = this.lineTop + 40 + Math.max(24, 20 + under(own));
      this.height = this.labelY + 10;
      return;
    }
    const steps = cantus.map((n) => n.step);
    const given = { low: Math.min(...steps), high: Math.max(...steps), top: TOP_LINE_STEP[clefs.cantus] };
    const [upper, lower] = above ? [own, given] : [given, own];
    const upperTop = Math.max(40, 28 + over(upper));
    this.labelY = upperTop + 40 + Math.max(36, 26 + under(upper));
    const lowerTop = this.labelY + Math.max(32, 16 + over(lower));
    this.height = lowerTop + 40 + Math.max(18, (this.picture.ties ? 17 : 12) + under(lower));
    this.lineTop = above ? upperTop : lowerTop;
    this.cantusTop = above ? lowerTop : upperTop;
  }

  left(i) { return this.clefWidth + i * this.bar; }
  // These count the notes of the line, not the bars.
  slotLeft(i) { return this.left(this.slots[i].bar) + this.slots[i].at * this.bar; }
  slotWidth(i) { return this.slots[i].length * this.bar; }
  marked(i, wholeBar) { return { x: wholeBar ? this.left(this.slots[i].bar) : this.slotLeft(i), y: 16, width: wholeBar ? this.bar : this.slotWidth(i) }; }
  middle(i) { return this.at(this.slots[i]); }
  // Against shorter notes a whole note stands at the beginning of its bar, right under or over the first one.
  // Where the lengths are mixed, all notes stand at the beginning of their time.
  at({ bar, at, length }) { return this.left(bar) + (at + (length === 1 ? this.shortest : this.picture.mixed ? Math.min(length, this.shortest) : length) / 2) * this.bar; }
  yOf(step) { return this.lineTop + (TOP_LINE_STEP[this.picture.clefs.line] - step) * 5; }

  ghost(i, n, kind) {
    const x = this.middle(i), y = this.yOf(n.step);
    const parts = [make('ellipse', { cx: x, cy: y, rx: 7, ry: 4.4, class: 'ghost ' + kind })];
    if (n.alter !== keyAlter(this.picture.signature, n.step)) parts.push(make('text', { x: x - 14, y: y + 4, class: 'label ghost-sign ' + kind }, { 1: '♯', 0: '♮', '-1': '♭' }[n.alter]));
    // Short ledger lines for notes outside the staff.
    const top = TOP_LINE_STEP[this.picture.clefs.line];
    const ledgers = [];
    for (let s = top + 2; s <= n.step; s += 2) ledgers.push(s);
    for (let s = top - 10; s >= n.step; s -= 2) ledgers.push(s);
    parts.push(...ledgers.map((s) => make('path', { d: `M${x - 10} ${this.yOf(s)} h20`, class: 'ghost ledger ' + kind })));
    return parts;
  }

  // Shows the note under the mouse. Pass null to remove it.
  hover(i, n, kind) {
    this.front?.querySelectorAll('.hover').forEach((el) => el.remove());
    if (n) this.front.append(...this.ghost(i, n, 'hover ' + kind));
  }

  // The small triangle above the selected bar. The whole strip above the bar can be clicked.
  playHere(i, label) {
    const x = this.middle(i) + 12;
    const g = make('g', { class: 'play-here', role: 'button', 'aria-label': label });
    g.append(make('title', {}, label));
    g.append(make('rect', { x: this.slotLeft(i), y: -4, width: this.slotWidth(i), height: 20 }));
    g.append(make('path', { d: `M${x} 3 L${x + 8} 7.8 L${x} 12.6 Z` }));
    return g;
  }

  // The bow from a note to its second half after the bar line, on the side without the stem.
  tie(i, step) {
    const up = step >= TOP_LINE_STEP[this.picture.clefs.line] - 4 ? -1 : 1; // the stem goes down from the middle line on
    const [from, to, y] = [this.middle(i - 1) + 3, this.middle(i) - 3, this.yOf(step) + 7 * up];
    const bend = (depth) => `${(from + to) / 2} ${y + depth * up}`;
    return make('path', { d: `M${from} ${y} Q${bend(11)} ${to} ${y} Q${bend(8)} ${from} ${y} Z`, class: 'tie' });
  }

  // Two small arrows on the bar line: the upper voice above, the lower voice below.
  arrows(x, { upper, lower, wrong }) {
    const g = make('g', { class: 'motion' + (wrong ? ' wrong' : '') });
    const arrow = (direction, y) => {
      const d = direction * 4;
      g.append(make('path', { d: `M${x - 5} ${y + d} L${x + 5} ${y - d} m${direction ? `-4.5 ${direction * -0.4} l4.5 ${direction * 0.4} l${-direction * direction * 1.2} ${direction * 4.4}` : '-3.5 -3 l3.5 3 l-3.5 3'}` }));
    };
    arrow(upper, this.labelY - 11);
    arrow(lower, this.labelY + 4);
    return g;
  }

  // Which bar and which height is under the mouse or finger?
  locate(event) {
    const box = this.svg.getBoundingClientRect();
    const x = (event.clientX - box.left) / this.scale;
    const y = (event.clientY - box.top) / this.scale;
    const time = (x - this.clefWidth) / this.bar;
    const bar = Math.max(0, this.slots.findLastIndex((s) => s.bar + s.at <= time)); // the place in the line
    const step = Math.round(TOP_LINE_STEP[this.picture.clefs.line] - (y - this.lineTop) / 5);
    const [low, high] = this.picture.range;
    const onOwnStaff = y > this.yOf(high.step) - 6 && y < this.yOf(low.step) + 6;
    return { bar, note: step > 0 ? inKey(this.picture.signature, step) : null, onOwnStaff };
  }

  // On a narrow screen, bring a bar to the middle.
  center(i) {
    const target = this.middle(i) * this.scale - this.box.clientWidth / 2;
    this.box.scrollTo({ left: target, behavior: 'smooth' });
  }
}
