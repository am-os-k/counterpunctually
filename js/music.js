// Notes and intervals. A note is written like "C#5"; middle C is C4.

const LETTERS = 'CDEFGAB';
const LETTER_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
const SIGN = { '-1': 'b', 0: '', 1: '#', 2: '##' };

// "C#5" -> { name, alter, step, midi }
// step counts white keys (C4 = 28), midi counts all keys (C4 = 60).
export function note(name) {
  const m = /^([A-G])(##|[#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('Not a note: ' + name);
  const letter = LETTERS.indexOf(m[1]);
  const alter = m[2] === '##' ? 2 : m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octave = Number(m[3]);
  return {
    name,
    alter,
    step: octave * 7 + letter,
    midi: (octave + 1) * 12 + LETTER_SEMITONES[letter] + alter,
  };
}

export function fromStep(step, alter = 0) {
  return note(LETTERS[step % 7] + SIGN[alter] + Math.floor(step / 7));
}

// "C#5" -> "C♯" for reading aloud in a sentence.
export function pretty(n) {
  return n.name.replace(/-?\d/, '').replaceAll('#', '♯').replace('b', '♭');
}

// A key signature is a number: 2 is two sharps, -3 is three flats, 0 is none.
const SHARPS = 'FCGDAEB';
export function keyAlter(signature = 0, step) {
  const place = SHARPS.indexOf(LETTERS[step % 7]);
  return place < signature ? 1 : 6 - place < -signature ? -1 : 0;
}
// The note on this line or space, with the sharp or flat of the key signature.
export const inKey = (signature, step) => fromStep(step, keyAlter(signature, step));
// How far a note is raised or lowered from what the key signature says.
export const accidental = (signature, n) => n.alter - keyAlter(signature, n.step);

// Which letter a black key gets when it is played on a piano or MIDI keyboard.
const BLACK_KEYS = { 1: ['C', 1], 3: ['E', -1], 6: ['F', 1], 8: ['G', 1], 10: ['B', -1] };

export function fromMidi(midi, signature = 0) {
  const pitch = midi % 12;
  const octave = Math.floor(midi / 12) - 1;
  for (let step = octave * 7; signature && step < octave * 7 + 7; step++) if (inKey(signature, step).midi === midi) return inKey(signature, step);
  const white = LETTER_SEMITONES.indexOf(pitch);
  if (white >= 0) return note(LETTERS[white] + octave);
  if (signature > 0) return note(LETTERS[LETTER_SEMITONES.indexOf(pitch - 1)] + '#' + octave);
  const [letter, alter] = BLACK_KEYS[pitch];
  return note(letter + SIGN[alter] + octave);
}

// The same key with its other name: C# <-> Db.
export function respell(n) {
  if (!n.alter) return n;
  const other = fromStep(n.step + n.alter, -n.alter);
  return other.midi === n.midi ? other : n;
}

const PERFECT = { '-1': 'd', 0: 'P', 1: 'A' }, IMPERFECT = { '-2': 'd', '-1': 'm', 0: 'M', 1: 'A' };

// B and B flat, or C and C sharp, in any octave. Right after each other in two voices they make a cross relation.
export const contradicts = (a, b) => Boolean(a && b) && a.step % 7 === b.step % 7 && a.alter !== b.alter;

// The interval between two notes, whichever is higher.
export function interval(a, b) {
  const [low, high] = a.step < b.step || (a.step === b.step && a.midi <= b.midi) ? [a, b] : [b, a];
  const steps = high.step - low.step;
  const semitones = high.midi - low.midi;
  const simple = steps % 7;
  const natural = LETTER_SEMITONES[simple] + 12 * Math.floor(steps / 7);
  const diff = semitones - natural;
  const canBePerfect = simple === 0 || simple === 3 || simple === 4;
  const quality = canBePerfect
    ? PERFECT[diff] ?? (diff < 0 ? 'd' : 'A')
    : IMPERFECT[diff] ?? (diff < 0 ? 'd' : 'A');
  const number = steps + 1;
  const perfect = quality === 'P' && simple !== 3;
  const imperfect = (quality === 'M' || quality === 'm') && (simple === 2 || simple === 5);
  return {
    label: quality + number, // "M6"
    quality,
    number,
    simple: simple + 1, // a tenth counts as a third
    semitones,
    kind: perfect ? 'perfect' : imperfect ? 'imperfect' : 'dissonant',
  };
}
