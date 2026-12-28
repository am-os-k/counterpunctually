// Mixes notes into one sound file (WAV), which js/sound.js plays in Safari. The browser's audio engine isn't used for that.

const LEVEL = 0.35; // of each note: as loud as in the other browsers
const LEAD = 0.05, REST = 0.3; // seconds of silence before the first note and after the last

// parts: { data, start, tuned, at, length, rise, dying }[], times in seconds.
//   data, start   the recorded note, and where in it to begin
//   tuned         how much faster it is played, to tune it
//   rise, dying   how long it takes to begin and to die away
export function mix(parts, rate) {
  const all = new Float32Array(Math.ceil((LEAD + REST + Math.max(0, ...parts.map((p) => p.at + p.length + p.dying))) * rate));
  for (const { data, start, tuned, at, length, rise, dying } of parts) {
    const first = Math.round((LEAD + at) * rate), held = length * rate, up = rise * rate, down = dying * rate;
    const count = Math.min(held + down, (data.length - 1 - start * rate) / tuned);
    for (let i = 0, from = start * rate; i < count; i++, from += tuned) {
      const k = Math.floor(from), sound = data[k] + (data[k + 1] - data[k]) * (from - k);
      all[first + i] += sound * LEVEL * Math.min(1, i / up, (held + down - i) / down);
    }
  }
  return all;
}

// Many loud notes together would go beyond what a file can hold: then all of it becomes softer.
export function wav(sound, rate) {
  const bytes = new ArrayBuffer(44 + sound.length * 2), view = new DataView(bytes);
  const word = (at, letters) => [...letters].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); word(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, sound.length * 2, true);
  let peak = 0.95;
  for (const x of sound) peak = Math.max(peak, Math.abs(x));
  const whole = new Int16Array(bytes, 44), scale = 32767 * 0.95 / peak;
  for (let i = 0; i < sound.length; i++) whole[i] = sound[i] * scale;
  return bytes;
}
