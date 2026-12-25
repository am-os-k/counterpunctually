// The on-screen piano.

import { fromStep, fromMidi, keyAlter, note, pretty } from './music.js';

export function buildPiano(box, range, onKey, signature) {
  let [low, high] = range.map((name) => note(name).step);
  // With a key signature the lowest note can be a black key to the left of the first white one, and the highest one to the right.
  if (keyAlter(signature, low) < 0) low--;
  if (keyAlter(signature, high) > 0) high++;
  const keys = document.createElement('div'); // wider than the screen on a phone, so it scrolls
  keys.className = 'keys';
  box.replaceChildren(keys);
  keys.style.setProperty('--keys', high - low + 1);
  for (let step = low; step <= high; step++) {
    const white = fromMidi(fromStep(step).midi, signature);
    keys.append(makeKey(white, 'white', step - low, onKey));
    const above = fromMidi(white.midi + 1, signature);
    if ([1, 3, 6, 8, 10].includes(above.midi % 12) && step < high) keys.append(makeKey(above, 'black', step - low, onKey));
  }
}

function makeKey(n, colour, position, onKey) {
  const key = document.createElement('button');
  key.className = 'key ' + colour;
  key.dataset.midi = n.midi;
  key.style.setProperty('--at', position);
  key.setAttribute('aria-label', n.name);
  key.tabIndex = -1; // the letter keys do the same job
  key.innerHTML = `<span>${pretty(n)}</span>`;
  // A mouse plays at once. A finger may be scrolling, so there we wait for the tap.
  let mouse = false;
  key.addEventListener('pointerdown', (e) => {
    mouse = e.pointerType === 'mouse';
    if (!mouse) return;
    e.preventDefault();
    onKey(n.midi);
  });
  key.addEventListener('click', () => {
    if (!mouse) onKey(n.midi);
    mouse = false;
  });
  return key;
}

// allowed: key numbers to light up. look: the ones of them that are worth another look. chosen and cantus: one key number or undefined.
export function paintPiano(box, { allowed = [], look = [], chosen, cantus }) {
  for (const key of box.querySelectorAll('.key')) {
    const midi = Number(key.dataset.midi);
    key.classList.toggle('allowed', allowed.includes(midi));
    key.classList.toggle('look', look.includes(midi));
    key.classList.toggle('chosen', midi === chosen);
    key.classList.toggle('cantus', midi === cantus);
  }
}

// Scrolls sideways only when this key is out of sight.
export function revealKey(box, midi) {
  const key = box.querySelector(`[data-midi="${midi}"]`);
  if (!key || box.scrollWidth <= box.clientWidth) return;
  const left = key.offsetLeft, right = left + key.offsetWidth;
  if (left >= box.scrollLeft && right <= box.scrollLeft + box.clientWidth) return;
  box.scrollTo({ left: (left + right - box.clientWidth) / 2 });
}
