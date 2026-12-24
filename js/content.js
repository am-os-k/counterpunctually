// Loads the texts and exercises, and knows their order and names.

import { load, link, el, fill, store, addressOf } from './page.js';

export const [ui, words, lessons, course, speciesExercises, drills, tunes, intervals, bellermann] = await Promise.all([
  'en/ui', 'en/species1', 'en/lessons', 'course',
  'exercises/species1-fux', 'exercises/species1-drills', 'exercises/melody', 'exercises/intervals', 'exercises/species1-bellermann',
].map((name) => load(`content/${name}.json`)));

Object.assign(words.marks, lessons.marks);
Object.assign(words.reasons, lessons.reasons);

export const melodies = tunes.exercises.map((e) => ({ ...e, notes: tunes.tunes[e.tune] }));
const exercises = [...melodies, ...intervals, ...speciesExercises, ...drills, ...bellermann];
const pages = Object.entries(lessons.pages).map(([id, page]) => ({ id, reading: true, ...page }));
const everything = [...pages, ...exercises];
export const byId = (id) => everything.find((e) => e.id === id);

// The course: subjects, each with six steps. A step is a row of items: pages to read, and exercises.
// The last step, further practice, is one page that lists its exercises in groups.
export const subjects = course.map((subject) => {
  const text = lessons.subjects[subject.id];
  const made = { ...subject, ...text };
  made.steps = (subject.steps ?? []).map((step) => ({
    ...step, subject: made, title: lessons.steps[step.id], about: text.steps[step.id],
    items: (step.items ?? [step.page]).map(byId),
    groups: Object.entries(step.groups ?? {}).map(([id, items]) => ({ title: lessons.pages[step.page].groups[id], items: items.map(byId) })),
  }));
  return made;
});
export const steps = subjects.flatMap((subject) => subject.steps);
export const stepOf = (e) => steps.find((step) => [...step.items, ...step.groups.flatMap((g) => g.items)].includes(e));
// The path you follow with "Next": everything except the exercises for further practice.
export const path = steps.flatMap((step) => step.items);
export const inOrder = steps.flatMap((step) => [...step.items, ...step.groups.flatMap((g) => g.items)]);

export const isDone = (e) => store.get('passed', []).includes(e.id);
export const isStepDone = (step) => !step.page && step.items.every(isDone);

// Where a rule is explained: the page and the place on it. A melody looks in the first subject first,
// a second voice in its own subject, and then in the first, because the rules for leaps are shared.
export function ruleLink(mark, melody) {
  const order = melody ? pages : [...pages].reverse();
  for (const page of order) {
    const rule = page.rules?.find((r) => r.marks.includes(mark));
    if (rule) return link(`${addressOf(page)}#${rule.id}`, 'rule-link', t('seeRule'));
  }
  return null;
}

// A sentence from ui.json, with {names} filled in.
export const t = (key, values) => fill(ui[key], values);

export function titleOf(e) {
  if (e.reading) return e.title;
  if (e.quiz) return lessons.quiz.titles[e.quiz] + (e.byEar ? ', ' + lessons.quiz.byEar : '');
  if (e.changes) return t('drillTitle');
  if (e.blank === 'all') return t('ownTitle', { mode: ui.modeNames[e.notes[0][0]] });
  if (e.blank) return t('fillTitle', { mode: ui.modeNames[e.notes[0][0]] });
  return t('exerciseTitle', { mode: ui.modeNames[e.final], position: ui.positions[e.position] });
}

// What comes after this item, as a button. After the last step of a subject, a word about what you can do now.
export function onward(e, className = 'button main') {
  const step = stepOf(e);
  const here = path.indexOf(e);
  if (here < 0) return [link(addressOf(byId(step.page)), className, t('backToMore'))]; // further practice
  const next = path[here + 1];
  const after = next && stepOf(next);
  if (after === step) return [link(addressOf(next), className, t('nextItem'))];
  if (after && after.id !== 'more' && after.subject === step.subject) return [link(addressOf(next), className, t('nextStep', { step: after.title }))];
  if (step.page) return next ? [link(addressOf(next), className, t('nextSubject', { title: after.subject.title }))] : [];
  // The test is done.
  const subject = steps.find((s) => s.id === 'ideas' && steps.indexOf(s) > steps.indexOf(step))?.subject;
  const finished = step.items.every(isDone);
  return [
    finished ? el('p', 'finished', step.subject.done) : null,
    subject ? link(addressOf(subject.steps[0].items[0]), className, t('nextSubject', { title: subject.title })) : null,
    link(addressOf(next), subject ? 'button' : className, lessons.steps.more),
    subject ? null : el('p', 'soft', t('nextLater')),
  ].filter(Boolean);
}
