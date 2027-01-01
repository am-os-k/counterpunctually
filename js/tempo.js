// The speed that you chose is kept by the kind of music: by the notes that keep it moving. A real piece keeps its own.
// A speed is { key, start }: where it is kept, and the speed before you have chosen one. Both count quarter notes in a minute.

import { settings, keep } from './settings.js';
import { store } from './page.js';

export const STARTS = { whole: 208, half: 172, quarter: 144, fast: 96, chorale: 86 };

// places: where the written notes stand, { length } in whole notes. A place without a length is a whole note.
// The shortest quarter of them decides, so that a few quick notes as decoration don't.
export function groupOf(places) {
  const lengths = places.map((place) => place.length ?? 1).sort((a, b) => a - b);
  const moving = lengths[Math.floor((lengths.length - 1) / 4)] ?? 0.5;
  return moving >= 0.9 ? 'whole' : moving >= 0.45 ? 'half' : moving >= 0.22 ? 'quarter' : 'fast';
}

export const speedOf = (key) => ({ key, start: STARTS[key] });
export const pieceSpeed = (page, work) => ({ key: `${page}: ${work.title}`, start: work.speed ?? STARTS.half });

export const bpmOf = ({ key, start }) => settings.speeds?.[key] ?? start;
// The slider of slow music counts quarter notes, and of the rest half notes.
export const unitOf = ({ start }) => (start < 100 ? 1 : 2);

export function chooseBpm({ key }, bpm) { settings.speeds = { ...settings.speeds, [key]: bpm }; }
export function keepBpm({ key }) { keep({ speeds: { ...store.get('settings', {}).speeds, [key]: settings.speeds?.[key] } }); }
