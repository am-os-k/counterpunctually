// Small things that every part of the function uses.

import { createHash, timingSafeEqual } from 'node:crypto';

export const env = (name, fallback = '') => process.env[name] || fallback;
export const setting = (name, fallback) => (Number(env(name)) > 0 ? Number(env(name)) : fallback); // limits, changeable in Scaleway
export const text = (x) => (typeof x === 'string' ? x.trim() : '');
export const isEmail = (x) => x.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(x);
export const day = (time = Date.now()) => new Date(time).toISOString().slice(0, 10);

const hash = (x) => createHash('sha256').update(x).digest();
export const isKey = (given, name) => Boolean(env(name)) && timingSafeEqual(hash(text(given)), hash(env(name)));

// Whether someone did this too often. Counted in memory only, under a hash.
const times = new Map();
export function tooMany(kind, who, most, minutes) {
  const key = kind + hash(who).toString('hex');
  const now = Date.now();
  const recent = (times.get(key) ?? []).filter((t) => now - t < minutes * 60e3);
  if (recent.length >= most) return true;
  if (times.size > 10000) times.clear();
  times.set(key, [...recent, now]);
  return false;
}

// One request at a time for each file, so that two can't overwrite each other's work.
const waiting = new Map();
export async function inTurn(key, run) {
  const turn = (waiting.get(key) ?? Promise.resolve()).catch(() => {}).then(run);
  waiting.set(key, turn);
  try { return await turn; } finally { if (waiting.get(key) === turn) waiting.delete(key); }
}

// Adds one to each of these numbers in a small file: { name: number }. most: how many names it can hold.
export const addOne = (storage, key, names, most) => inTurn(key, async () => {
  const counts = new Map(Object.entries(JSON.parse((await storage.get(key)) ?? '{}')));
  for (const name of names) if (counts.has(name) || counts.size < most) counts.set(name, (counts.get(name) ?? 0) + 1);
  await storage.put(key, JSON.stringify(Object.fromEntries(counts)));
});

export const EMAIL_SETTINGS = ['TEM_SECRET_KEY', 'TEM_PROJECT_ID', 'MAIL_FROM'];
export async function sendEmail(to, subject, body) {
  const answer = await fetch(`${env('TEM_URL', 'https://api.scaleway.com')}/transactional-email/v1alpha1/regions/${env('TEM_REGION', 'fr-par')}/emails`, {
    method: 'POST',
    headers: { 'X-Auth-Token': env('TEM_SECRET_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_id: env('TEM_PROJECT_ID'), from: { email: env('MAIL_FROM'), name: 'Counterpunctually' }, to: [{ email: to }], subject, text: body }),
  });
  if (!answer.ok) throw new Error('email ' + answer.status);
}
