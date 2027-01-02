// Draws the staves with VexFlow, and adds our own labels, arrows and coloured notes.

import { inKey, keyAlter } from './music.js';
import { CELLS, restSizes } from './rhythm.js';

const SVG = 'http://www.w3.org/2000/svg';
// All sizes are in VexFlow's units, where two staff lines are 10 apart.
const CLEF_WIDTH = 46; // and more when there is a key signature
const KEYS = { '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 1: 'G', 2: 'D', 3: 'A', 4: 'E' }; // the major key with that signature
const MIN_BAR = 58;
const GLIDE = 450; // milliseconds that a move of the score takes
const DURATION = { 1.5: 'wd', 1: 'w', 0.75: 'hd', 0.5: 'h', 0.375: 'qd', 0.25: 'q', 0.1875: '8d', 0.125: '8', 0.0625: '16', 0.03125: '32' };
const DOTTED = [1.5, 0.75, 0.375, 0.1875];
const TOP_LINE_STEP = { treble: 38, bass: 26 }; // F5 and A3

const CLEF_STEPS = TOP_LINE_STEP.treble - TOP_LINE_STEP.bass;
// In a score with short notes: the room after a bar line, for a new clef before one, for a sign before a note, and from a note to the next one.
const LEAD = 12, SMALL_CLEF = 20, SIGN_ROOM = 10;
const roomFor = (length) => 13 + 85 * Math.max(0, length - 0.03125) ** 0.8;

const OVER_CLEF = { treble: 19, bass: 6 }, UNDER_CLEF = { treble: 17, bass: 2 }; // how far a clef and a bit of air reach outside the staff

const make = (tag, attributes, text) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
  if (text !== undefined) el.textContent = text;
  return el;
};

const vexKey = (n) => `${n.name[0].toLowerCase()}${n.name.slice(1, -1)}/${n.name.slice(-1)}`;

// turns: { 9: "treble", 13: "bass" } are the bars, counted from 0, where a staff changes its clef.
export const clefIn = (bar, clef, turns = {}) => turns[Object.keys(turns).map(Number).filter((b) => b <= bar).at(-1)] ?? clef;
// The step that would stand at the same height in the first clef of the staff.
export const stepAs = (step, bar, clef, turns) => step + ({ treble: 0, bass: CLEF_STEPS }[clefIn(bar, clef, turns)] - { treble: 0, bass: CLEF_STEPS }[clef]);

export class Score {
  constructor(box) {
    this.box = box;
    this.aim = null; // where the score is gliding to
    for (const type of ['pointerdown', 'wheel', 'touchstart']) box.addEventListener(type, () => (this.aim = null), { passive: true }); // you take over
  }

  // Without a cantus it draws one staff, with the names of the leaps (moves[]) under it.
  // For three or four voices there are "staves", from the top down: { notes, slots, clef, low, high, room, from }. "from" is where the
  // notes of that staff begin in the line, when they are yours. Then "rows" has the labels and motions between the staves,
  // one row for each space: a label for each of its "slots", and a motion for each bar.
  // "room" is how low and high the notes will usually go.
  // picture: { fit, fitHeight, signature, cantus, line, above, clefs, selected, playing, noteClass[], labels[], motions[], hints[] }
  // slots says where each note of the line stands, when there are more notes than bars: { bar, at, length }[].
  // ties[i]: note i is the note before it, held over the bar line.
  // clock: { span, begin, end } for bars that aren't one whole note, or a line that begins with an upbeat. "span" is the length
  // of a bar, and "begin" and "end" say when the line does, in whole notes from the beginning of the first bar.
  // measures: when each bar begins, and at the end when the last one is over, for a piece in which not all bars are equally long.
  // Where a piece with "measures" has eighths or shorter notes, it is "fine": each bar is as wide
  // as its notes need, and the short notes of each beat share a beam.
  // Its rests stand as they are written.
  // figures: what stands under the lowest staff, { bar, at, figures: [{ number, alter, alone }] }[]. pause: a fermata on the last note.
  // names: whose line each staff has, from the top down, in one or two short lines each: ["Cantus", "firmus"]. They stand over the clef.
  // selected: the place in the line that you are in. moment: something else to play from, { bar, at, length }, also where only another voice
  // has a note. It has a mark of its own, and so has the selected note when the whole bar around it is marked (wholeBar).
  // firstBar: the number of the first bar, when it is a passage from the middle of a piece.
  // tight: narrow bars, for a melody by itself in long notes.
  // aligned: notes that begin together stand exactly together, whatever their lengths. For music that you only read.
  // mixed: the notes have different lengths, which can change while you write. Then every bar has room for four and a bit.
  draw(picture) {
    const { Renderer, Stave } = window.VexFlow;
    this.picture = picture;
    this.slots = picture.slots ?? picture.line.map((_, bar) => ({ bar, at: 0, length: 1 }));
    const count = this.slots.at(-1).bar + 1;
    this.clock = picture.clock ?? { span: 1, begin: 0, end: picture.measures?.at(-1) ?? count };
    const bars = this.clock.end - this.clock.begin; // in whole notes, which is the same unless there is a clock
    const least = Math.min(...this.slots.map((s) => s.length));
    this.fine = Boolean(picture.measures) && least <= 0.125;
    this.shortest = this.fine ? least : picture.mixed ? 0.25 : Math.min(...this.slots.map((s) => s.length));
    this.even = picture.aligned ? Math.min(0.25, least) : null; // how much time the place of a note stands for
    const perBar = Math.round(1 / this.shortest);
    this.arrange();
    const signature = picture.signature ?? 0;
    const longest = Math.max(0, ...(picture.names ?? []).flatMap((name) => name?.map((word) => word.length) ?? []));
    this.clefWidth = Math.max(CLEF_WIDTH + 11 * Math.abs(signature), 5.4 * longest);
    this.scale = this.box.clientWidth < 700 ? 1.12 : !picture.cantus ? 1.4 : innerHeight < 880 ? 1.2 : 1.4; // smaller on low laptop screens
    let minBar = picture.tight ? 60 : picture.clock ? 160 : picture.mixed ? 148 : perBar > 2 ? 32 * perBar : perBar > 1 ? 37 * perBar : MIN_BAR;
    const small = picture.tight ? 56 : picture.clock ? 150 : picture.mixed ? 126 : perBar > 2 ? 30 * perBar : perBar > 1 ? 32 * perBar : 46;
    if (this.fine) {
      const all = this.box.clientWidth / (this.clefWidth + this.spread(count, 0) + 2); // a few bars get a little smaller to be seen whole
      this.scale = Math.min(this.box.clientWidth < 700 ? 1.05 : 1.2, all < 0.84 ? 2 : all);
    }
    if (picture.fit && !this.fine && (this.box.clientWidth >= 500 || this.box.clientWidth >= this.clefWidth + small * bars + 2)) { // an example is small enough to be seen whole, unless a long line would get too small to read
      minBar = small;
      this.scale = Math.min(this.scale, Math.max(0.85, this.box.clientWidth / (this.clefWidth + minBar * bars + 2)));
    }
    if (this.staves.length > 3 && !picture.fit && this.box.clientWidth >= 700) { // four staves have the explanation beside them, so there is less room
      minBar = picture.clock ? 160 : picture.free ? 130 : 46;
      this.scale = Math.min(1.2, Math.max(0.9, this.box.clientWidth / (this.clefWidth + minBar * bars + 2)));
    } else if (this.staves.length > 3 && !picture.fit) this.scale = 1; // on a phone all four should be in view
    if (picture.fitHeight) { // on a phone held sideways the staves have to fit in the height that is left
      minBar = picture.clock ? 150 : picture.mixed ? 126 : perBar > 2 ? 30 * perBar : perBar > 1 ? 32 * perBar : 40;
      const whole = this.box.clientWidth / (this.clefWidth + minBar * bars + 2); // all bars in view, if they needn't get small for it
      this.scale = Math.min(1.4, this.box.clientHeight / this.height, Math.max(1, whole));
    }
    const room = this.box.clientWidth / this.scale;
    if (this.fine) minBar = this.spread(count, room - this.clefWidth - 2) / bars;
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
      back.append(make('rect', { ...this.marked(picture.selected, picture.wholeBar), y: 16, height: this.height - 22, rx: 5, class: 'selected-bar' }));
      // With two lines to write, a frame shows which one you are in.
      if (this.staves.filter((s) => s.from !== undefined).length > 1 && !picture.wholeBar) {
        const { top } = this.staffOf(picture.selected);
        back.append(make('rect', { ...this.marked(picture.selected), y: top - 13, height: 66, rx: 5, class: 'selected-staff' }));
      }
    }
    const { moment } = picture, here = moment ?? this.slots[picture.selected]; // what the small triangle plays from
    if (moment || (here && picture.wholeBar && here.length < this.clock.span)) {
      back.append(make('rect', { ...this.spanOf(here), y: 16, height: this.height - 22, rx: 5, class: picture.selected == null ? 'selected-bar' : 'selected-note' }));
    }
    if (picture.playing != null) {
      back.append(make('rect', { ...this.markSpan(picture.playing), y: 16, height: this.height - 22, rx: 5, class: 'playing-bar' }));
    }

    const whole = Array.from({ length: count }, (_, bar) => ({ bar, at: 0, length: 1 }));
    for (const { top, notes, clef, from, slots = from === undefined ? whole : this.slots, ties, classes, turns } of this.staves) {
      const own = from !== undefined;
      for (let i = 0; i < count; i++) {
        const x = i === 0 ? 1 : this.left(i);
        const stave = new Stave(x, top - 40, i === 0 ? this.widthOf(0) + this.clefWidth - 1 : this.widthOf(i));
        stave.setStyle({ strokeStyle: lines, fillStyle: ink });
        const here = clefIn(i, clef, turns);
        if (i === 0) stave.addClef(clef);
        if (turns?.[i + 1]) stave.addEndClef(turns[i + 1], 'small');
        if (i === 0 && signature) stave.addKeySignature(KEYS[signature]);
        if (i === count - 1) stave.setEndBarType(picture.goesOn ? 1 : picture.clock ? 2 : 3);
        stave.setContext(context).draw();
        const drawn = [], signs = {}; // the last sign on each line or space of this bar
        for (const [k, slot] of slots.entries()) if (slot.bar === i) {
          const n = notes[k], held = own ? picture.ties?.[from + k] : ties?.[k];
          if (n) {
            const sign = held ? false : n.alter !== (signs[n.step] ?? keyAlter(signature, n.step)) || (!this.fine && n.alter !== keyAlter(signature, n.step)); // in long notes a sign is repeated, in short ones it holds for the bar
            if (!held) signs[n.step] = n.alter;
            drawn.push({ slot, ...this.makeNote(n, { slot, kind: own ? picture.noteClass[from + k] : classes?.[k], sign, clef: here, colours, ink }) });
          }
        }
        const beams = this.beamed(drawn);
        for (const { slot, vexNote, kind } of drawn) {
          context.openGroup('note ' + (kind || ''));
          this.place(vexNote, stave, this.at(slot) - (slot.length >= 1 ? 8.5 : 6), context);
          context.closeGroup();
        }
        beams.forEach((beam) => beam.setContext(context).setStyle({ fillStyle: ink, strokeStyle: ink }).draw());
        for (const slot of this.rests(slots, i)) this.drawRest({ stave, clef: here, context, ink, length: slot.length, slot });
      }
    }

    const front = make('g', {});
    svg.append(front);
    this.front = front;
    (picture.ties || []).forEach((tie, i) => tie && front.append(this.tie(this.slots[i - 1], this.slots[i], picture.line[i].step, this.staffOf(i))));
    for (const staff of this.staves) staff.ties?.forEach((tie, k) => tie && front.append(this.tie(staff.slots[k - 1], staff.slots[k], staff.notes[k].step, staff)));
    // A first bar that is shorter than the next is an upbeat, and the last bar then has what is left. Neither is a change of time.
    const pickup = Boolean(picture.measures) && (picture.firstBar ?? 1) === 1 && picture.measures[1] < picture.measures[2] - picture.measures[1];
    const upbeat = this.clock.begin > 0 || pickup ? 1 : 0; // that bar has no number
    for (let i = upbeat; i < count; i++) front.append(make('text', { x: perBar > 1 ? this.left(i) + 9 : this.at({ bar: i, at: 0, length: 1 }), y: 11, class: 'label bar-number' }, i + (picture.firstBar ?? 1) - upbeat));
    // Where the time changes: how many half notes a bar has now.
    for (let i = 1; i < count; i++) if (picture.measures && !(pickup && (i === 1 || i === count - 1)) && this.lengthOf(i) !== this.lengthOf(i - 1)) front.append(make('text', { x: this.left(i) + 30, y: 11, class: 'label bar-number' }, `${2 * (picture.measures[i + 1] - picture.measures[i])}/2`));
    for (const { name, top, clef } of this.staves) name?.forEach((word, k) => front.append(make('text', { x: 3, y: top - OVER_CLEF[clef] - 11 * (name.length - 1 - k), class: 'label voice-name' }, word)));
    if (picture.pause) front.append(this.fermata());
    (picture.figures ?? []).forEach((f) => f.figures.forEach((figure, k) => front.append(this.figure(figure, this.at({ ...f, length: 0.25 }), this.figureY + 14 * k))));
    if (here) front.append(this.playHere(here, picture.playLabel));
    // In a chorale so many notes can be on offer that they would run into one another. Then neighbours stand side by side, and
    // the ones with a sharp or flat of their own are only on the piano.
    const offered = picture.hints || [], many = picture.clock && offered.length > 8;
    const drawn = offered.filter((n) => !many || n.alter === keyAlter(picture.signature, n.step));
    const close = picture.clock && drawn.some((n) => drawn.some((other) => other.step === n.step + 1));
    drawn.forEach((n) => front.append(...this.ghost(picture.selected, n, n.look ? 'hint look' : 'hint', close ? (n.step % 2 ? 7.5 : -7.5) : 0)));
    (picture.moves || []).forEach((m, i) => m && front.append(make('text', { x: this.slotLeft(i), y: this.labelY, class: 'label move ' + m.kind }, m.label)));
    (picture.rows ?? [picture]).forEach(({ labels, motions, slots = this.slots }, k) => {
      const y = this.labelYs[k];
      labels.forEach((label, i) => {
        if (!label || this.underHints(slots[i], y)) return;
        if (label.kind === 'perfect') front.append(make('circle', { cx: this.at(slots[i]), cy: y - 4, r: 10.5, class: 'ring' }));
        front.append(make('text', { x: this.at(slots[i]), y, class: 'label interval ' + label.kind }, label.label));
      });
      motions.forEach((m, i) => m && front.append(this.arrows(picture.rows ? this.left(i) : this.slotLeft(i), y, m)));
    });
    this.box.scrollLeft = scroll;
  }

  // kind: "wrong", "given", or "copy" for a note of the melody that both voices share, "found" for the answer to a question. sign: it needs a sharp, flat or natural.
  makeNote(n, { slot, kind, sign, clef, colours, ink }) {
    const { StaveNote, Accidental, Dot } = window.VexFlow;
    const vexNote = new StaveNote({ keys: [vexKey(n)], duration: DURATION[slot.length], clef, autoStem: true });
    const variable = { wrong: '--bad', given: '--soft', copy: '--accent', found: '--good' }[kind];
    const own_colour = variable ? colours.getPropertyValue(variable).trim() : ink;
    vexNote.setStyle({ fillStyle: own_colour, strokeStyle: own_colour });
    vexNote.setLedgerLineStyle?.({ strokeStyle: ink });
    if (variable) vexNote.setFlagStyle?.({ fillStyle: own_colour, strokeStyle: own_colour });
    if (sign) vexNote.addModifier(new Accidental({ 2: '##', 1: '#', 0: 'n', '-1': 'b' }[n.alter]), 0);
    if (slot.sign === '@') vexNote.addModifier(new window.VexFlow.Articulation('a@a').setPosition(3), 0);
    else if (slot.sign) vexNote.addModifier(new window.VexFlow.Ornament({ '^': 'mordent', _: 'mordentInverted' }[slot.sign]), 0);
    if (DOTTED.includes(slot.length)) Dot.buildAndAttach([vexNote]);
    return { vexNote, kind };
  }

  // In a chorale, and where notes are very short, the short notes of one beat share a beam. In a bar of three eighths that is the whole bar. Call this before they are drawn, so that they lose their flags.
  beamed(drawn) {
    if (!this.picture.clock && !this.picture.measures) return [];
    const beat = this.fine && drawn.length && this.lengthOf(drawn[0].slot.bar) === 0.375 ? 0.375 : 0.25;
    let group = 0;
    const short = drawn.filter(({ slot }) => slot.length < 0.25), beats = [];
    short.forEach((d, k) => {
      const before = short[k - 1]?.slot;
      if (!before || Math.floor(before.at / beat) !== Math.floor(d.slot.at / beat) || (this.fine && before.at + before.length !== d.slot.at)) beats[group++] = [];
      beats[group - 1].push(d);
    });
    return beats.filter((notes) => notes.length > 1).map((notes) => new window.VexFlow.Beam(notes.map((d) => d.vexNote), true));
  }

  // The pause at the end of a line, over the last note of the top staff.
  fermata() {
    const [{ top, slots, notes, high, room }] = this.staves, x = this.at(slots.at(-1));
    const y = Math.min(top - 7, this.yOf(Math.max(notes.at(-1)?.step ?? 0, 0), this.staves[0]) - (notes.at(-1)?.step < TOP_LINE_STEP[this.staves[0].clef] - 4 ? 40 : 10));
    const g = make('g', { class: 'fermata' });
    g.append(make('path', { d: `M${x - 8} ${y} a8 7.5 0 0 1 16 0 a8 6.2 0 0 0 -16 0 Z` }), make('circle', { cx: x, cy: y - 1.6, r: 1.5 }));
    return g;
  }

  figure({ number, alter, alone }, x, y) {
    const sign = { 1: '♯', 0: '♮', '-1': '♭' }[alter] ?? '';
    return make('text', { x: x - (sign && !alone ? 3 : 0), y, class: 'label figure' }, sign + (alone ? '' : number));
  }

  // The rests of a bar. The time before the line comes in has no place of its own. Rests that follow each other become one.
  rests(slots, bar) {
    const alone = slots.filter((s) => s.rest && s.bar === bar), before = bar === 0 ? slots[0].at : 0;
    if (this.picture.measures) return alone; // written as they should be seen
    if (this.picture.clock) { // here a rest stays on its own beat
      let at = 0;
      const opening = [1, 0.5, 0.25, 0.125].flatMap((length) => (at + length <= before ? [{ bar, at: (at += length) - length, length }] : []));
      return [...opening, ...alone];
    }
    if (this.fine) return alone;
    const spans = [];
    for (const { at, length } of [...(before ? [{ at: 0, length: before }] : []), ...alone]) {
      if (spans.at(-1)?.end === at) spans.at(-1).end = at + length;
      else spans.push({ at, end: at + length });
    }
    return spans.flatMap(({ at, end }) => {
      let from = at * CELLS;
      return restSizes(from, end * CELLS).map((size) => ({ bar, at: ((from += size) - size) / CELLS, length: size / CELLS }));
    });
  }

  drawRest({ stave, clef, context, ink, length, slot }) {
    const whole = length >= 1; // it also fills a bar of triple time
    // It stands on the middle line, but a whole rest hangs from the line above that.
    const [middle, above] = clef === 'bass' ? ['d/3', 'f/3'] : ['b/4', 'd/5'];
    const rest = new window.VexFlow.StaveNote({ keys: [whole ? above : middle], duration: DURATION[whole ? 1 : length] + 'r', clef });
    rest.setStyle({ fillStyle: ink, strokeStyle: ink });
    if (!whole && DOTTED.includes(length)) window.VexFlow.Dot.buildAndAttach([rest]);
    this.place(rest, stave, (whole ? this.timeX(slot.bar, slot.at) + (this.lengthOf(slot.bar) * this.bar) / 2 : this.at(slot)) - 6, context);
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
    const { cantus, line, range, clefs, above } = this.picture;
    const over = ({ room = [], ...s }) => ((room[1] ?? s.high) - TOP_LINE_STEP[s.clef]) * 5; // how far notes reach above the top line
    const under = (s) => (TOP_LINE_STEP[s.clef] - 8 - (s.room?.[0] ?? s.low)) * 5; // and below the bottom line
    let staves = this.picture.staves;
    if (!staves) {
      const own = { notes: line, clef: clefs.line, low: range[0].step, high: range[1].step, from: 0 };
      const steps = cantus?.map((n) => n.step);
      const given = cantus && { notes: cantus, clef: clefs.cantus, low: Math.min(...steps), high: Math.max(...steps) };
      staves = !cantus ? [own] : above ? [own, given] : [given, own];
    }
    staves = staves.map((staff, k) => ({ ...staff, name: this.picture.names?.[k] }));
    const nameRoom = ({ name, clef }) => (name ? OVER_CLEF[clef] + 11 * name.length : 0);
    // Four staves stand close together, and closer still where no intervals are written between them.
    const four = staves.length > 3, bare = four && !this.picture.rows?.length;
    let top = Math.max(four ? 32 : 40, nameRoom(staves[0]), 28 + over(staves[0])) + (this.picture.pause ? 10 : this.fine ? 16 : 0);
    this.labelYs = [];
    this.staves = staves.map((staff, k) => {
      if (k) {
        const before = top, y = top + 40 + (bare ? Math.max(12, 7 + under(staves[k - 1])) : Math.max(four ? 29 : 36, (four ? 23 : 26) + under(staves[k - 1])));
        this.labelYs.push(y);
        top = y + (bare ? Math.max(12, 7 + over(staff)) : Math.max(four ? 23 : 32, (four ? 14 : 16) + over(staff)));
        if (this.picture.measures) top = Math.max(top, before + 40 + UNDER_CLEF[staves[k - 1].clef] + OVER_CLEF[staff.clef]); // no intervals keep these clefs apart
        if (staff.name) top = Math.max(top, before + 40 + UNDER_CLEF[staves[k - 1].clef] + nameRoom(staff));
      }
      return { ...staff, top };
    });
    if (staves.length === 1) { // the names of the leaps stand under the only staff
      this.labelY = top + 40 + Math.max(24, 20 + under(staves[0]));
      this.height = this.labelY + 10;
    } else this.height = top + 40 + Math.max(18, (this.picture.ties ? 17 : 12) + under(staves.at(-1))) + (this.fine ? 22 : 0); // room for beams
    if (this.picture.figures) {
      this.figureY = this.height + 8;
      this.height += 16 + 14 * (Math.max(1, ...this.picture.figures.map((f) => f.figures.length)) - 1);
    }
  }

  // "bar" is the width of a whole note.
  startOf(i) { return this.picture.measures?.[i] ?? i * this.clock.span; }
  left(i) {
    if (this.fine) return this.clefWidth + this.grid[i].left;
    return this.clefWidth + Math.max(0, this.startOf(i) - this.clock.begin) * this.bar;
  }
  // Where each moment stands in a bar with short notes: this.grid[bar] = { width, spots: [{ at, x }] }, with the end of the bar as the last spot.
  // Long notes get less room than their length asks for. Returns the width of all bars together.
  spread(count, room) {
    const { measures, signature = 0 } = this.picture;
    this.grid = Array.from({ length: count }, (_, bar) => {
      const span = measures[bar + 1] - measures[bar], signed = new Set(), moments = new Set([0]);
      for (const { notes, slots, from } of this.staves) {
        const signs = {};
        slots.forEach((s, k) => {
          if (s.bar !== bar) return;
          moments.add(s.at);
          const n = this.picture.ties?.[from + k] ? null : notes[k];
          if (n && n.alter !== (signs[n.step] ?? keyAlter(signature, n.step))) signed.add(s.at);
          if (n) signs[n.step] = n.alter;
        });
      }
      const begins = [...moments].sort((a, b) => a - b);
      let x = LEAD;
      const spots = begins.map((at, k) => {
        const here = x += signed.has(at) ? SIGN_ROOM : 0;
        x += roomFor((begins[k + 1] ?? span) - at);
        return { at, x: here };
      });
      return { spots: [...spots, { at: span, x }], width: x + (this.staves.some((s) => s.turns?.[bar + 1]) ? SMALL_CLEF : 0) };
    });
    const total = this.grid.reduce((sum, { width }) => sum + width, 0), stretch = Math.max(1, room / total);
    let left = 0;
    for (const bar of this.grid) {
      bar.width *= stretch;
      bar.left = left;
      left += bar.width;
      for (const spot of bar.spots) if (spot.at) spot.x = bar.spots[0].x + (spot.x - bar.spots[0].x) * stretch;
    }
    return left;
  }
  // From one moment to another, for a mark.
  reach({ bar, at, length }) { return this.fine ? Math.max(8, this.timeX(bar, at + length) - this.timeX(bar, at)) : length * this.bar; }
  lengthOf(i) { return this.startOf(i + 1) - this.startOf(i); } // in whole notes
  widthOf(i) {
    if (this.fine) return this.grid[i].width;
    return (Math.min(this.clock.end, this.startOf(i + 1)) - Math.max(this.clock.begin, this.startOf(i))) * this.bar;
  }
  // Where a moment stands from left to right.
  timeX(bar, at) {
    if (this.fine) {
      const { spots } = this.grid[bar], k = Math.max(1, spots.findIndex((s) => s.at >= at)), a = spots[k - 1], b = spots[k];
      return this.left(bar) + a.x + (b.x - a.x) * (at - a.at) / (b.at - a.at);
    }
    return this.clefWidth + (this.startOf(bar) + at - this.clock.begin) * this.bar;
  }
  // These count the notes of the line, not the bars.
  slotLeft(i) { return this.timeX(this.slots[i].bar, this.slots[i].at); }
  slotWidth(i) { return this.reach(this.slots[i]); }
  spanOf({ bar, at, length }) { return { x: this.timeX(bar, at), width: this.reach({ bar, at, length }) }; }
  timeOf({ bar, at }) { return this.startOf(bar) + at; }
  // Where the mark that moves along stands: on a place in the line, or on a stretch of time, see markAt in js/sound.js.
  markSpan(mark) { return typeof mark === 'number' ? { x: this.slotLeft(mark), width: this.slotWidth(mark) } : this.spanOf(mark); }
  // Every moment when something begins, in whichever voice: { bar, at, length }[]. Each lasts until the next one.
  moments() {
    const whole = Array.from({ length: this.slots.at(-1).bar + 1 }, (_, bar) => ({ bar, at: 0 }));
    const all = this.staves.flatMap(({ from, slots = from === undefined ? whole : this.slots }) => slots).sort((a, b) => this.timeOf(a) - this.timeOf(b));
    const begins = all.filter((s, k) => !k || this.timeOf(s) > this.timeOf(all[k - 1]));
    return begins.map(({ bar, at }, k) => ({ bar, at, length: (begins[k + 1] ? this.timeOf(begins[k + 1]) : this.clock.end) - this.timeOf({ bar, at }) }));
  }
  // The moment under the mouse or finger, whichever staff that is on.
  momentAt(event) {
    const x = (event.clientX - this.svg.getBoundingClientRect().left) / this.scale + (this.fine ? 7 : 0), all = this.moments();
    return all.findLast((m) => this.timeX(m.bar, m.at) <= x) ?? all[0];
  }
  // The staff that is nearest to the mouse or finger, counted from the top.
  staffAt(event) {
    const y = (event.clientY - this.svg.getBoundingClientRect().top) / this.scale;
    const far = this.staves.map(({ top }) => Math.abs(top + 20 - y));
    return far.indexOf(Math.min(...far));
  }
  marked(i, wholeBar) { return { x: wholeBar ? this.left(this.slots[i].bar) : this.slotLeft(i), width: wholeBar ? this.widthOf(this.slots[i].bar) : this.slotWidth(i) }; }
  middle(i) { return this.at(this.slots[i]); }
  // Against shorter notes a whole note stands at the beginning of its bar, right under or over the first one.
  // Where the lengths are mixed, all notes stand at the beginning of their time.
  at({ bar, at, length }) {
    if (this.fine) return length === this.lengthOf(bar) && length > 0.5 ? this.timeX(bar, 0) + 8 : this.timeX(bar, at) + 6;
    return this.picture.clock ? this.timeX(bar, at + 0.095) : this.left(bar) + (this.picture.measures ? 4 : 0) + (at + (this.even ?? (length === 1 ? this.shortest : this.picture.mixed ? Math.min(length, this.shortest) : length)) / 2) * this.bar;
  }
  // The staff that place i of the line is on.
  staffOf(i = 0) { return this.staves.findLast((s) => s.from <= i) ?? this.staves.find((s) => s.from !== undefined); }
  yOf(step, staff) { return staff.top + (TOP_LINE_STEP[staff.clef] - step) * 5; }

  // Where staves stand close together, a green note can need the place of an interval. It comes back when you have chosen.
  underHints(slot, y) {
    const { hints = [], selected } = this.picture;
    return hints.length > 0 && Math.abs(this.at(slot) - this.middle(selected)) < 20 && hints.some((n) => Math.abs(this.yOf(n.step, this.staffOf(selected)) - (y - 4)) < 15);
  }

  ghost(i, n, kind, aside = 0) {
    const staff = this.staffOf(i), x = this.middle(i) + aside, y = this.yOf(n.step, staff);
    const parts = [make('ellipse', { cx: x, cy: y, rx: 7, ry: 4.4, class: 'ghost ' + kind })];
    if (n.alter !== keyAlter(this.picture.signature, n.step)) parts.push(make('text', { x: x - 14, y: y + 4, class: 'label ghost-sign ' + kind }, { 1: '♯', 0: '♮', '-1': '♭' }[n.alter]));
    // Short ledger lines for notes outside the staff.
    const top = TOP_LINE_STEP[staff.clef];
    const ledgers = [];
    for (let s = top + 2; s <= n.step; s += 2) ledgers.push(s);
    for (let s = top - 10; s >= n.step; s -= 2) ledgers.push(s);
    parts.push(...ledgers.map((s) => make('path', { d: `M${x - 10} ${this.yOf(s, staff)} h20`, class: 'ghost ledger ' + kind })));
    return parts;
  }

  // Shows the note under the mouse. Pass null to remove it.
  hover(i, n, kind) {
    this.front?.querySelectorAll('.hover').forEach((el) => el.remove());
    if (n) this.front.append(...this.ghost(i, n, 'hover ' + kind));
  }

  // The small triangle above the note that is chosen. The whole strip above it can be clicked.
  playHere(slot, label) {
    const x = this.at(slot) + (slot.at ? -4 : 12); // beside the number of the bar, or right over a later note
    const g = make('g', { class: 'play-here', role: 'button', 'aria-label': label });
    g.append(make('title', {}, label));
    const span = this.spanOf(slot); // a finger needs some room, also over a short note
    g.append(make('rect', { x: span.x, width: Math.max(span.width, 36), y: -4, height: 24 }));
    g.append(make('path', { d: `M${x} 3 L${x + 8} 7.8 L${x} 12.6 Z` }));
    return g;
  }

  // The bow from a note to its second half after the bar line, on the side without the stem.
  tie(before, slot, step, staff) {
    step = stepAs(step, slot.bar, staff.clef, staff.turns);
    const up = step >= TOP_LINE_STEP[staff.clef] - 4 ? -1 : 1; // the stem goes down from the middle line on
    const [from, to, y] = [this.at(before) + 3, this.at(slot) - 3, this.yOf(step, staff) + 7 * up];
    const bend = (depth) => `${(from + to) / 2} ${y + depth * up}`;
    return make('path', { d: `M${from} ${y} Q${bend(11)} ${to} ${y} Q${bend(8)} ${from} ${y} Z`, class: 'tie' });
  }

  // Two small arrows on the bar line: the upper voice above, the lower voice below.
  arrows(x, labelY, { upper, lower, wrong }) {
    const g = make('g', { class: 'motion' + (wrong ? ' wrong' : '') });
    const arrow = (direction, y) => {
      const d = direction * 4;
      g.append(make('path', { d: `M${x - 5} ${y + d} L${x + 5} ${y - d} m${direction ? `-4.5 ${direction * -0.4} l4.5 ${direction * 0.4} l${-direction * direction * 1.2} ${direction * 4.4}` : '-3.5 -3 l3.5 3 l-3.5 3'}` }));
    };
    arrow(upper, labelY - 11);
    arrow(lower, labelY + 4);
    return g;
  }

  // Which bar and which height is under the mouse or finger? Over a staff that isn't yours, "moment" is what you point at there.
  locate(event) {
    const box = this.svg.getBoundingClientRect();
    const x = (event.clientX - box.left) / this.scale;
    const y = (event.clientY - box.top) / this.scale;
    const time = (x - this.clefWidth) / this.bar + this.clock.begin, { span } = this.clock;
    const { staves } = this.picture;
    // Of two staves of your own, the nearest one counts.
    const staff = this.staves.filter((s) => s.from !== undefined).reduce((a, b) => (Math.abs(y - b.top - 20) < Math.abs(y - a.top - 20) ? b : a));
    // the place in the line
    const bar = (staves ? staff.from : 0) + Math.max(0, (staves ? staff.slots : this.slots).findLastIndex((s) => s.bar * span + s.at <= time));
    const step = Math.round(TOP_LINE_STEP[staff.clef] - (y - staff.top) / 5);
    const onOwnStaff = y > this.yOf(staff.high, staff) - 6 && y < this.yOf(staff.low, staff) + 6;
    const near = this.staves.reduce((a, b) => (Math.abs(y - b.top - 20) < Math.abs(y - a.top - 20) ? b : a));
    const moment = onOwnStaff || near.from !== undefined ? null : this.momentAt(event);
    return { moment, bar, note: step > 0 ? inKey(this.picture.signature, step) : null, onOwnStaff };
  }

  // What stands on the staves, from the top down, for js/export.js. "place" is where a note of your own stands in the line.
  voices() {
    const whole = Array.from({ length: this.slots.at(-1).bar + 1 }, (_, bar) => ({ bar, at: 0, length: 1 }));
    const time = ({ bar, at, length }) => ({ start: bar * this.clock.span + at, length });
    return this.staves.map(({ notes, clef, from, ties, slots = from === undefined ? whole : this.slots }) => {
      const written = slots.map((slot, k) => ({
        ...time(slot), n: notes[k], tied: Boolean(from === undefined ? ties?.[k] : this.picture.ties?.[from + k]), place: from === undefined ? undefined : from + k,
      })).filter(({ n }) => n);
      const rests = whole.flatMap(({ bar }) => this.rests(slots, bar)).map((slot) => ({ ...time(slot), rest: true }));
      return { clef, own: from !== undefined, notes: [...written, ...rests].sort((a, b) => a.start - b.start) };
    });
  }

  // While it plays, only the mark moves. Returns false when there is no mark yet.
  follow(i) {
    const mark = this.svg?.querySelector('.playing-bar');
    if (!mark) return false;
    this.picture.playing = i;
    const { x, width } = this.markSpan(i);
    mark.setAttribute('x', x);
    mark.setAttribute('width', width);
    return true;
  }

  // When the score is wider than the screen it stays still until you get to the last bar that is wholly in view. That bar
  // then goes to the left, with about half of the bar before it still showing. Going back, the score moves only when you
  // get to a bar that isn't wholly in view, which then goes to the right, with half of the bar after it.
  turnTo(i) { this.turnToMoment(this.slots[i]); }
  turnToMoment(slot) {
    const view = this.box.clientWidth, from = this.aim ?? this.box.scrollLeft, edge = 8 * this.scale; // the arrows on a bar line stay in view
    const { bar } = slot, last = this.slots.at(-1).bar, onward = bar > this.seen;
    this.seen = bar;
    const lo = (b) => (b ? this.left(b) * this.scale : 0), hi = (b) => (this.left(b) + this.widthOf(b)) * this.scale;
    const inView = (b) => lo(b) >= from - 1 && hi(b) <= from + view + 1;
    let to = from;
    if (hi(bar) - lo(bar) + 2 * edge <= view) {
      // How much of a neighbouring bar shows: half of it, or what there is room for.
      const peek = (b) => Math.max(edge, Math.min((this.widthOf(b) * this.scale) / 2, view - (hi(bar) - lo(bar)) - edge));
      const off = !inView(bar);
      if ((onward && (off || (bar < last && !inView(bar + 1)))) || (off && hi(bar) > from + view + 1)) {
        to = bar ? lo(bar) - peek(bar - 1) : 0;
        if (!off && to - from < view / 5) to = from; // not worth moving for
      } else if (off) to = hi(bar) + (bar < last ? peek(bar + 1) : edge) - view;
    } else { // a bar wider than the screen is followed from note to note
      const start = bar ? lo(bar) - edge : 0, end = hi(bar) + edge;
      const left = this.timeX(bar, slot.at) * this.scale - edge, right = left + Math.min(this.reach({ ...slot, length: Math.min(slot.length, this.lengthOf(bar) - slot.at) }) * this.scale, view / 2) + edge;
      if (from < start - 1 || from + view > end + 1 || left < from - 1 || right > from + view + 1) {
        if (left < from - 1 && !onward) to = Math.max(start, right - (view * 3) / 4);
        else to = right <= start + view ? start : Math.min(left - view / 4, end - view);
      }
    }
    this.glide(Math.max(0, Math.min(to, this.box.scrollWidth - view)));
  }
  // Brings a bar into view at once, at the right edge, so that you also see what comes before it.
  reveal(bar) {
    const end = (this.left(bar) + this.widthOf(bar)) * this.scale + 8 * this.scale;
    if (end > this.box.scrollLeft + this.box.clientWidth) this.box.scrollLeft = end - this.box.clientWidth;
  }
  // Moves there in a moment, or jumps if you have switched animations off. It goes on when the score is drawn again.
  glide(to) {
    if (to === this.aim) return;
    const from = this.box.scrollLeft;
    this.aim = null;
    if (Math.abs(to - from) < 1) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (this.box.scrollLeft = to);
    this.aim = to;
    let begun;
    const step = (now) => {
      if (this.aim !== to) return; // you took over, or it is going somewhere else
      const done = Math.min(1, (now - (begun ??= now)) / GLIDE);
      this.box.scrollLeft = from + (to - from) * (1 - Math.cos(Math.PI * done)) / 2;
      if (done < 1) requestAnimationFrame(step);
      else this.aim = null;
    };
    requestAnimationFrame(step);
  }
}
