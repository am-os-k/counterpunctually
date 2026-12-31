// Real music for three or more free voices, to hear and look at. No voice is given, and nothing is written here.
//
// Each voice is written bar by bar, as in js/imitation.js: "r:w | A4:h. G4:q | F4:h~ | F4:w". What you write is what you see.
// A bar is as long as the notes in it, so three half notes make a bar of triple time. "w." fills one.

import { note, interval } from './music.js';

const LENGTHS = { w: 1, h: 0.5, q: 0.25, e: 0.125 };

// { first: "...", second: "..." } from the top down -> everything js/example.js wants to know. Notes and rests of all voices stand
// in one row, voice after voice: "answer" has the notes, null for a rest, "slots" their places and "ties" which are held over from the one before.
// "measures" says when each bar begins, in whole notes, and at the end when the last one is over.
export function readPiece(written) {
  const names = Object.keys(written), measures = [0];
  const tracks = [], voices = [], ties = [];
  names.forEach((name, voice) => {
    const slots = [], line = [];
    let held = false;
    written[name].split('|').forEach((words, bar) => {
      let at = 0;
      for (const word of words.trim().split(/\s+/)) {
        const [, pitch, letter, dot, tie] = /^([A-G][#b]?\d|r):([whqe])(\.?)(~?)$/.exec(word);
        const length = LENGTHS[letter] * (dot ? 1.5 : 1);
        slots.push({ bar, at, length, voice, ...(pitch === 'r' && { rest: true }) });
        line.push(pitch === 'r' ? null : note(pitch));
        ties.push(held);
        held = Boolean(tie);
        at += length;
      }
      measures[bar + 1] ??= measures[bar] + at;
      if (measures[bar + 1] !== measures[bar] + at) throw new Error(`Bar ${bar + 1} of the ${name} voice is not as long as in the others.`);
    });
    tracks.push(slots);
    voices.push(line);
  });
  const starts = tracks.map((_, v) => tracks.slice(0, v).reduce((sum, slots) => sum + slots.length, 0));
  return { names, tracks, voices, ties, slots: tracks.flat(), answer: voices.flat(), starts, measures };
}
export const timeOf = (piece, { bar, at }) => piece.measures[bar] + at;

// The place in the row of what each voice does at this moment, a rest too.
export const placesAt = (piece, { bar, at }) => piece.tracks.map((slots, v) => piece.starts[v] + slots.findLastIndex((s) => s.bar < bar || (s.bar === bar && s.at <= at)));

// The places to colour for an answer, and the intervals to show there.
// voices: the ones that the question is about. With two, you see the interval between them, with one none, and else those above the lowest note.
export function answerAt(piece, moment, voices = null) {
  const sounding = placesAt(piece, moment), about = voices?.map((name) => piece.names.indexOf(name));
  const noteOf = (v) => piece.answer[sounding[v]];
  const places = about ? about.map((v) => sounding[v]) : sounding.filter((i) => piece.slots[i].bar === moment.bar && piece.slots[i].at === moment.at);
  if (about?.length === 1) return { places, labels: [] };
  const heard = (about?.length === 2 ? about : piece.names.map((_, v) => v)).filter(noteOf);
  const low = heard.reduce((a, b) => (noteOf(b).midi <= noteOf(a).midi ? b : a));
  const labels = heard.filter((v) => v !== low).map((v) => ({ row: Math.min(v, piece.names.length - 2), label: interval(noteOf(low), noteOf(v)) }));
  return { places: places.filter((i) => piece.answer[i]), labels };
}
