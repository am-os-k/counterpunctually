// Plays the recorded notes in sounds/. An instrument is loaded only when it is first needed.

// The browser's own offline mixer makes one sound file of the notes, and its ordinary player plays it. Notes that were played live, one
// by one as they came, sometimes began at a wrong pitch and jumped to the right one on a Mac and an iPhone, although the browser had
// been given the right ones.
const RATE = 44100; // of the files in sounds/
const LEAD = 0.02; // seconds of silence before the first note
let opener; // opens the files in sounds/
let speaker; // the player
let playing = []; // what it plays: { name, midi, at, length }[]
const instruments = {}; // name -> promise of [{ midi, buffer, start, skipped }]
let index; // the list of files, from sounds/sounds.json

// Safari lets a player begin only in answer to a click. This moment of silence does, and after it the player may begin at any time.
let unlocked = false;
function wake() {
  if (!speaker) {
    speaker = new Audio();
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // on an iPhone: obeys the silent switch, and other music goes on
  }
  if (unlocked || !speaker.paused) return;
  start(new Float32Array(RATE / 100)).then(() => (unlocked = true), () => {});
}

const isPipe = (name) => name === 'organ' || name === 'recorder';

// Find where the note really starts. Safari leaves a moment in front of an MP3 file with a faint trace of the sound that follows, up
// to 11% of its strength. A string is loud at once, so there anything fainter is skipped. A pipe begins softly.
function findStart(buffer, pipe) {
  const data = buffer.getChannelData(0);
  let peak = 0;
  for (const x of data) peak = Math.max(peak, Math.abs(x));
  const first = data.findIndex((x) => Math.abs(x) > peak * (pipe ? 0.02 : 0.13));
  return Math.max(0, first / buffer.sampleRate - (pipe ? 0.004 : 0.0005));
}

// A pipe needs a moment to find its pitch: the lowest of the organ begin up to a semitone too high, the lowest of the recorder an
// octave. sounds/sounds.json says for each file how many seconds pass until it is within 12 cents and close to its full
// strength. Playing begins there, with a short rise so that it doesn't click.
const RISE = 0.012, STRING_RISE = 0.001;

// How long a note takes to die away. If it is too long, you hear it through the beginning of the next note.
const dying = (name) => (isPipe(name) ? 0.05 : 0.08);

async function fetchOk(url) {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(url + ' ' + answer.status);
  return answer;
}

export function loadInstrument(name) {
  wake();
  return fetchInstrument(name);
}

// When a page with music opens, so that the first note doesn't have to wait for this. If it fails, the first click tries again.
export const getReady = (name) => fetchInstrument(name).catch(() => {});

function fetchInstrument(name) {
  instruments[name] ??= (async () => {
    opener ??= new OfflineAudioContext(1, 1, RATE);
    index ??= await (await fetchOk('sounds/sounds.json')).json();
    return Promise.all(index[name].map(async ([file, midi, skip = 0]) => {
      const bytes = await (await fetchOk(`sounds/${name}/${file}`)).arrayBuffer();
      const buffer = await opener.decodeAudioData(bytes);
      return { midi, buffer, start: findStart(buffer, isPipe(name)) + skip, skipped: skip > 0 };
    }));
  })().catch((error) => {
    delete instruments[name]; // so that the next click tries again
    throw error;
  });
  return instruments[name];
}

// notes: [{ midi, at, length }] in seconds from now. It is done when they begin to sound.
// If something silences them while the instrument still loads, they never sound.
let silenced = 0; // how often
let begun = null; // a promise for the last ones
export const playNotes = (name, notes) => (begun = begin(name, notes));
async function begin(name, notes) {
  const before = silenced;
  const sound = await mix(name, await loadInstrument(name), notes);
  if (silenced !== before) return;
  playing = notes.map((n) => ({ ...n, name }));
  await start(sound);
}

// A mixer with hundreds of notes is slow, because it works on all of them all the time. So each stretch of a few seconds is mixed by
// itself. At the end everything goes through the compressor together, which keeps many loud notes from becoming too loud.
const STRETCH = 4; // seconds
async function mix(name, samples, notes) {
  // A few notes, like the ones you click on, fit into one stretch. Then one pass is enough.
  if (notes.every((n) => n.at + n.length < STRETCH)) return mixStretch(name, samples, notes, true);
  const stretches = Object.entries(Object.groupBy(notes, (n) => Math.floor(n.at / STRETCH)));
  const end = Math.max(0, ...notes.map((n) => n.at + n.length));
  const last = new OfflineAudioContext(1, Math.ceil((LEAD + end + 0.3) * RATE), RATE);
  const all = last.createBuffer(1, last.length, RATE), sum = all.getChannelData(0);
  await Promise.all(stretches.map(async ([i, some]) => {
    const from = i * STRETCH, part = await mixStretch(name, samples, some.map((n) => ({ ...n, at: n.at - from })));
    part.forEach((x, k) => { sum[from * RATE + k] += x; });
  }));
  const source = last.createBufferSource();
  source.buffer = all;
  source.connect(last.createDynamicsCompressor()).connect(last.destination);
  source.start();
  return (await last.startRendering()).getChannelData(0);
}

// squeeze: there is only this one, so it goes through the compressor here.
async function mixStretch(name, samples, notes, squeeze = false) {
  const end = Math.max(0, ...notes.map((n) => n.at + n.length));
  const mixer = new OfflineAudioContext(1, Math.ceil((LEAD + end + (squeeze ? 0.3 : 0.2)) * RATE), RATE);
  let out = mixer.destination;
  if (squeeze) (out = mixer.createDynamicsCompressor()).connect(mixer.destination);
  for (const { midi, at, length } of notes) {
    const best = samples.reduce((a, b) => (Math.abs(b.midi - midi) < Math.abs(a.midi - midi) ? b : a));
    const source = mixer.createBufferSource(), volume = mixer.createGain(), begin = LEAD + at, over = begin + length;
    source.buffer = best.buffer;
    source.playbackRate.value = 2 ** ((midi - best.midi) / 12); // play it faster or slower to tune it
    volume.gain.setValueAtTime(0, begin);
    volume.gain.linearRampToValueAtTime(0.5, begin + (best.skipped ? RISE : STRING_RISE));
    volume.gain.setValueAtTime(0.5, over);
    volume.gain.linearRampToValueAtTime(0, over + dying(name));
    source.connect(volume).connect(out);
    source.start(begin, best.start);
  }
  return (await mixer.startRendering()).getChannelData(0);
}

// from: where to begin, in seconds. What comes before it is left out of the file.
let left = 0; // out of what plays now, in seconds
async function start(sound, from = 0) {
  left = from;
  URL.revokeObjectURL(speaker.src);
  speaker.src = URL.createObjectURL(new Blob([wav(sound.subarray(from * RATE))], { type: 'audio/wav' }));
  try { await speaker.play(); } catch (error) {
    if (error.name !== 'AbortError') throw error; // that one says: it was stopped, or something else plays now
  }
}

// A sound file (WAV) with one channel of 16 bits.
export function wav(sound) {
  const words = (text) => [...text].map((c) => c.charCodeAt(0)), number = (n) => [n, n >> 8, n >> 16, n >> 24], size = sound.length * 2;
  const head = [words('RIFF'), number(36 + size), words('WAVEfmt '), number(16), [1, 0, 1, 0], number(RATE), number(RATE * 2), [2, 0, 16, 0], words('data'), number(size)];
  const bytes = new Uint8Array(44 + size);
  bytes.set(head.flat());
  const samples = new Int16Array(bytes.buffer, 44);
  for (let i = 0; i < sound.length; i++) samples[i] = Math.max(-1, Math.min(1, sound[i])) * 32767;
  return bytes;
}

export function silence() {
  silenced += 1;
  speaker?.pause();
  playing = [];
}

// Whatever is playing goes on with another instrument, at the same place. Until that is ready you hear the old one.
let wanted;
export async function changeInstrument(name) {
  wanted = name;
  const samples = await loadInstrument(name);
  await begun?.catch(() => {}); // the notes may still be in the mixer
  const notes = playing, before = silenced;
  if (wanted !== name || speaker.paused || !notes.length || notes[0].name === name) return;
  const sound = await mix(name, samples, notes);
  if (wanted !== name || silenced !== before || speaker.paused) return; // another one was chosen in the meantime, or it is over
  playing = notes.map((n) => ({ ...n, name }));
  await start(sound, left + speaker.currentTime);
}

// Loads the instrument that is chosen, also when that changes while it loads.
export async function loadChosen(settings) {
  let name;
  do await loadInstrument(name = settings.sound); while (name !== settings.sound);
}

// After a choice in a list of sounds. If the new one can't be loaded, the old one stays. Returns whether it worked.
export async function chooseSound(settings, name) {
  const before = settings.sound;
  settings.sound = name;
  try { await changeInstrument(name); } catch {
    if (settings.sound === name) settings.sound = before;
    return false;
  }
  return true;
}

// Notes that are held over the bar line sound as one. ties[i]: note i is the note before it, held.
export function joinTies(notes, ties) {
  const joined = [];
  notes.forEach((n, i) => {
    if (n && ties[i] && joined.length) joined.at(-1).length += n.length;
    else if (n) joined.push({ ...n });
  });
  return joined;
}

// When a place comes, in whole notes from the beginning of the first bar.
const timeIn = ({ bar, at }) => bar + at;

// What a line sounds like from a moment on: { midi, at, length }[]. What is still sounding then is played from there on.
export function notesFrom(start, line, slots, ties = [], timeOf = timeIn) {
  const cut = slots.map((slot, i) => {
    const begin = Math.max(timeOf(slot), start), end = timeOf(slot) + slot.length;
    return line[i] && end > begin ? { midi: line[i].midi, at: begin - start, length: end - begin } : null;
  });
  return joinTies(cut, cut.map((_, i) => ties[i] && Boolean(cut[i - 1])));
}

// The places where something new begins, in whichever voice, from left to right. timeOf(i) says when.
export const newPlaces = (count, timeOf) => Array.from({ length: count }, (_, i) => i).sort((a, b) => timeOf(a) - timeOf(b)).filter((i, k, all) => !k || timeOf(i) > timeOf(all[k - 1]));

// Where the mark that moves along stands at a moment: the last of these places that has begun. Before the first of them there
// is an opening rest, which has no place of its own. The mark then gets that stretch of time itself: { bar, at, length }.
export function markAt(places, timeOf, time) {
  if (places.length && time < timeOf(places[0])) return { bar: 0, at: 0, length: timeOf(places[0]) };
  return places.findLast((i) => timeOf(i) <= time) ?? places[0];
}
