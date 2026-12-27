// What you have chosen for this device: the same everywhere in the app.

import { store } from './store.js';

export const settings = { mode: 'guided', hints: true, piano: true, sound: 'piano', bpm: 86, midi: false, midiName: '', ...store.get('settings', {}) };

// Keeps what you change for the next time: keep({ hints: false }).
export function keep(changes) {
  Object.assign(settings, changes);
  store.set('settings', { ...store.get('settings', {}), ...changes });
}
