// Takes a piece out of the app: as a score file for notation programs (MusicXML), or as a MIDI file.
//
// Both begin with the same piece, which doesn't depend on how a line is written or stored:
//   { title, about, signature, begin, end, span, bpm, sound, parts: [{ name, clef, notes }] }
// notes: { n, start, length, tied, rest }[], in whole notes from the beginning of the first bar, in the order they sound.
// "tied" means that it is the note before it, held on. Where nothing stands there is a rest.
// span is the length of a bar. "begin" and "end" say when the piece does: with an upbeat it begins later than 0.
// bpm counts quarter notes. sound: one of the instruments in PROGRAMS.
// js/exercise/saving.js makes the piece from what is on the staves.

import { keyAlter } from './music.js';

// "My first piece!" -> "my-first-piece"
export const fileName = (title) => title.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}\u0300-\u036f]+/gu, '-').replace(/^-|-$/g, '').normalize('NFC') || 'piece';

const PROGRAMS = { piano: 1, organ: 20, harpsichord: 7, recorder: 75 }; // General MIDI, counted from 1
const SOUNDS = { piano: 'keyboard.piano', organ: 'keyboard.organ.pipe', harpsichord: 'keyboard.harpsichord', recorder: 'wind.flutes.recorder' };

// ---------------------------------------------------------------- the score

const UNIT = 64; // the shortest note that can be written is a 64th
const NAMES = { 64: 'whole', 32: 'half', 16: 'quarter', 8: 'eighth', 4: '16th', 2: '32nd', 1: '64th' };
const CLEFS = { treble: ['G', 2], bass: ['F', 4] };
const units = (time) => Math.round(time * UNIT);

// [name, dotted] of a note or rest of this many units, or undefined when it can't be written as one.
function valueOf(size) {
  return NAMES[size] ? [NAMES[size], false] : size % 3 === 0 && NAMES[size / 3 * 2] ? [NAMES[size / 3 * 2], true] : undefined;
}
// The longest notes, one after the other, that fill this many units.
function values(size) {
  const parts = [];
  for (let left = size; left > 0; left -= parts.at(-1)) {
    parts.push(valueOf(left) ? left : Math.max(...Object.keys(NAMES).map(Number).filter((s) => s <= left)));
  }
  return parts;
}
// The same for a rest, which is never dotted and always stands where its own length could begin. at: where in the bar.
function rests(at, size) {
  const parts = [];
  for (let from = at; from < at + size; from += parts.at(-1)) {
    parts.push(Math.max(...Object.keys(NAMES).map(Number).filter((s) => s <= at + size - from && from % s === 0)));
  }
  return parts;
}

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// One voice, cut into what can be written in each bar: [{ n, at, size, from, to }]. from, to: tied to the piece before or after it.
function cut(notes, bars) {
  const pieces = bars.map(() => []);
  const last = {}; // the piece before
  notes.forEach((note) => {
    if (!note.n && !note.rest) return;
    let first = true;
    const start = units(note.start), end = units(note.start + note.length);
    bars.forEach((bar, k) => {
      const from = Math.max(start, bar.start), to = Math.min(end, bar.end);
      if (from >= to) return;
      let at = from;
      for (const size of note.rest ? (valueOf(to - from) ? [to - from] : rests(from - bar.line, to - from)) : values(to - from)) {
        const held = Boolean(note.n) && (!first || note.tied) && last.piece?.n?.midi === note.n.midi && last.end === at;
        const piece = { n: note.n, at, size, from: held };
        if (held) last.piece.to = true;
        pieces[k].push(piece);
        [last.piece, last.end] = [piece, at + size];
        at += size;
        first = false;
      }
    });
  });
  return pieces;
}

const restXml = (size) => {
  const [type, dotted] = valueOf(size);
  return `<note><rest/><duration>${size}</duration><voice>1</voice><type>${type}</type>${dotted ? '<dot/>' : ''}</note>`;
};

function barXml(pieces, bar, signature) {
  if (!pieces.length || pieces.every((p) => !p.n) && pieces.reduce((sum, p) => sum + p.size, 0) === bar.end - bar.start) {
    return [`<note><rest measure="yes"/><duration>${bar.end - bar.start}</duration><voice>1</voice></note>`];
  }
  const out = [], signs = {}; // the last sign on each line or space of this bar
  let now = bar.start;
  const restTo = (time) => { out.push(...rests(now - bar.line, time - now).map(restXml)); now = time; };
  for (const { n, at, size, from, to } of pieces) {
    if (at > now) restTo(at);
    now = at + size;
    if (!n) { out.push(restXml(size)); continue; }
    const letter = n.name[0], octave = n.name.replace(/^[A-G][#b]*/, ''), line = letter + octave;
    const sign = !from && n.alter !== (signs[line] ?? keyAlter(signature, n.step)) ? { 1: 'sharp', 0: 'natural', '-1': 'flat' }[n.alter] : null;
    if (!from) signs[line] = n.alter;
    const [type, dotted] = valueOf(size);
    const ties = [from && 'stop', to && 'start'].filter(Boolean);
    out.push(`<note><pitch><step>${letter}</step>${n.alter ? `<alter>${n.alter}</alter>` : ''}<octave>${octave}</octave></pitch><duration>${size}</duration>`
      + ties.map((t) => `<tie type="${t}"/>`).join('') + `<voice>1</voice><type>${type}</type>${dotted ? '<dot/>' : ''}${sign ? `<accidental>${sign}</accidental>` : ''}`
      + (ties.length ? `<notations>${ties.map((t) => `<tied type="${t}"/>`).join('')}</notations>` : '') + '</note>');
  }
  if (now < bar.end) restTo(bar.end);
  return out;
}

export function toMusicXml(piece) {
  const { title, about, signature = 0, begin = 0, end, span = 1, bpm, sound, parts } = piece;
  const bars = Array.from({ length: Math.ceil(end / span - 1e-6) }, (_, i) => ({ line: units(i * span), start: units(Math.max(begin, i * span)), end: units(Math.min(end, (i + 1) * span)) }));
  const upbeat = begin > 0;
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="4.0">', `<work><work-title>${escape(title)}</work-title></work>`,
    `<identification><encoding><software>Counterpunctually</software></encoding>${about ? `<source>${escape(about)}</source>` : ''}</identification>`,
    '<part-list>',
    ...parts.map(({ name }, i) => `<score-part id="P${i + 1}"><part-name>${escape(name)}</part-name><score-instrument id="P${i + 1}-I1"><instrument-name>${escape(name)}</instrument-name><instrument-sound>${SOUNDS[sound]}</instrument-sound></score-instrument>`
      + `<midi-instrument id="P${i + 1}-I1"><midi-channel>${channel(i) + 1}</midi-channel><midi-program>${PROGRAMS[sound]}</midi-program></midi-instrument></score-part>`),
    '</part-list>'];
  parts.forEach(({ clef, notes }, i) => {
    lines.push(`<part id="P${i + 1}">`);
    const pieces = cut(notes, bars), [sign, line] = CLEFS[clef];
    bars.forEach((bar, k) => {
      lines.push(`<measure number="${k + (upbeat ? 0 : 1)}"${upbeat && !k ? ' implicit="yes"' : ''}>`);
      if (!k) {
        lines.push(`<attributes><divisions>${UNIT / 4}</divisions><key><fifths>${signature}</fifths></key><time><beats>${span * 4}</beats><beat-type>4</beat-type></time><clef><sign>${sign}</sign><line>${line}</line></clef></attributes>`);
        if (!i) lines.push(`<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`);
      }
      lines.push(...barXml(pieces[k], bar, signature));
      if (k === bars.length - 1) lines.push('<barline location="right"><bar-style>light-heavy</bar-style></barline>');
      lines.push('</measure>');
    });
    lines.push('</part>');
  });
  return [...lines, '</score-partwise>', ''].join('\n');
}

// ---------------------------------------------------------------- MIDI

const TICKS = 480; // in a quarter note
const channel = (i) => (i < 9 ? i : i + 1); // the tenth is for drums
const ticks = (time) => Math.round(time * 4 * TICKS);

const bytes = (number, count) => Array.from({ length: count }, (_, i) => (number >>> (8 * (count - 1 - i))) & 255);
// A number in groups of seven bits, as MIDI files write the time between two events.
function varying(number) {
  const out = [number & 127];
  while ((number >>>= 7)) out.unshift((number & 127) | 128);
  return out;
}
const ascii = (text) => [...new TextEncoder().encode(text)];
const meta = (kind, data) => [255, kind, ...varying(data.length), ...data];
const chunk = (name, data) => [...ascii(name), ...bytes(data.length, 4), ...data];
// events: [time in ticks, bytes][]
function track(events, end) {
  let now = 0;
  const data = [...events, [end, meta(47, [])]].flatMap(([time, event]) => { const wait = varying(time - now); now = time; return [...wait, ...event]; });
  return chunk('MTrk', data);
}

// The notes as they sound: one that is held on is a single note. MIDI has no upbeat, so that waits until its place in the first bar.
export function sounding(notes) {
  const out = [];
  for (const { n, start, length, tied } of notes) {
    if (!n) continue;
    const before = out.at(-1);
    if (tied && before?.midi === n.midi && Math.abs(before.end - start) < 1e-6) before.end = start + length;
    else out.push({ midi: n.midi, start, end: start + length });
  }
  return out;
}

export function toMidi(piece) {
  const { title, signature = 0, end, span = 1, bpm, sound, parts } = piece;
  const last = ticks(end);
  const first = track([
    [0, meta(3, ascii(title))],
    [0, meta(81, bytes(Math.round(60e6 / bpm), 3))],
    [0, meta(88, [span * 4, 2, 24, 8])],
    [0, meta(89, [signature & 255, 0])],
  ], last);
  const others = parts.map(({ name, notes }, i) => {
    const events = sounding(notes).flatMap(({ midi, start, end }) => [[ticks(start), [144 + channel(i), midi, 80]], [ticks(end), [128 + channel(i), midi, 0]]]);
    events.sort((a, b) => a[0] - b[0] || a[1][0] - b[1][0]); // one note ends before the next begins
    return track([[0, meta(3, ascii(name))], [0, [192 + channel(i), PROGRAMS[sound] - 1]], ...events], last);
  });
  return new Uint8Array([...chunk('MThd', [...bytes(1, 2), ...bytes(parts.length + 1, 2), ...bytes(TICKS, 2)]), first, others].flat(2));
}
