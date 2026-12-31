// The mixed review: which ideas come up in a round. What you got wrong comes back sooner, what you knew comes back later.
//
// Each idea has a card: { id, type }. What is kept about it, under 'review.<id>' (js/store.js), is { level, due }:
// how often in a row you knew it, and the first round in which it is due again. Rounds are counted, not days, so
// nothing piles up while you are away.

import { shuffled } from './quiz.js';

export const COUNT = 8;
// About this many of each type in a round, as far as there are enough.
const SHARE = { mistake: 4, ear: 3, note: 1 };
const WAIT = 16; // rounds, at most

export function after(card, right, round) {
  if (!right) return { level: 0, due: round + 1 };
  const level = (card?.level ?? 0) + 1;
  return { level, due: round + Math.min(WAIT, 2 ** level) };
}

// First what you got wrong, then what is new or due again, and only then what you knew not long ago.
function inTurn(cards, states, round, random) {
  const groups = [[], [], []];
  for (const card of shuffled(cards, random)) {
    const state = states(card.id);
    groups[!state || state.due <= round ? (state && !state.level ? 0 : 1) : 2].push(card);
  }
  groups[2].sort((a, b) => states(a.id).due - states(b.id).due);
  // Half of a share at most is what you got wrong, so there is always something else too.
  return (share) => {
    const [wrong, due, later] = groups;
    const first = wrong.splice(0, Math.ceil(share / 2));
    return [...first, ...due, ...wrong, ...later];
  };
}

// The cards of one round, in any order. states: id -> what is kept about it, or undefined.
export function pickCards(cards, states, round, random = Math.random, count = COUNT) {
  const queues = Object.entries(SHARE).map(([type, share]) => ({ share, list: inTurn(cards.filter((c) => c.type === type), states, round, random)(share) }));
  const picked = queues.flatMap(({ share, list }) => list.splice(0, share)).slice(0, count);
  // A type with too few leaves room for the others.
  while (picked.length < count && queues.some((q) => q.list.length)) {
    for (const q of queues) if (picked.length < count && q.list.length) picked.push(q.list.shift());
  }
  return shuffled(picked, random);
}
