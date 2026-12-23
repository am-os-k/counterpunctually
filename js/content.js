// Loads the texts and exercises, and knows their order and names.

import { load, link, fill, addressOf, lessonAddress } from './page.js';

export const [ui, words, lessons, course, speciesExercises, drills, tunes, intervals, bellermann] = await Promise.all([
  'en/ui', 'en/species1', 'en/lessons', 'course',
  'exercises/species1-fux', 'exercises/species1-drills', 'exercises/melody', 'exercises/intervals', 'exercises/species1-bellermann',
].map((name) => load(`content/${name}.json`)));

Object.assign(words.marks, lessons.marks);
Object.assign(words.reasons, lessons.reasons);

export const melodies = tunes.exercises.map((e) => ({ ...e, notes: tunes.tunes[e.tune] }));
export const inOrder = [...melodies, ...intervals, ...speciesExercises, ...drills, ...bellermann];
export const byId = (id) => inOrder.find((e) => e.id === id);

// Every lesson, with the part of the course it belongs to.
export const allLessons = course.flatMap((part) => (part.lessons ?? []).map((lesson) => ({ ...lesson, part, title: lessons.lessons[lesson.id].title })));
export const lessonOf = (e) => allLessons.find((lesson) => lesson.exercises.includes(e.id));

// A sentence from ui.json, with {names} filled in.
export const t = (key, values) => fill(ui[key], values);

export function titleOf(e) {
  const lesson = lessonOf(e);
  if (lesson) return `${lesson.title} ${lesson.exercises.indexOf(e.id) + 1}`;
  if (drills.includes(e)) return t('drillTitle', { number: drills.indexOf(e) + 1 });
  return t('exerciseTitle', { mode: ui.modeNames[e.final], position: ui.positions[e.position] });
}

// What kind of exercise it is, for the buttons under a lesson.
export function kindOf(e) {
  if (e.quiz) return lessons.quiz.titles[e.quiz] + (e.byEar ? ', ' + lessons.quiz.byEar : '');
  if (e.changes) return ui.drills;
  return e.blank === 'all' ? ui.modeNames[e.notes[0][0]] : ui.fillIn;
}

// After an exercise: the next one, or the next lesson when this one is done. Null after the last.
export function nextLink(e) {
  const following = inOrder[inOrder.indexOf(e) + 1];
  if (!following) return null;
  const lesson = lessonOf(following);
  if (lesson && lesson !== lessonOf(e)) return link(lessonAddress(lesson), '', t('nextLesson', { title: lesson.title }));
  return link(addressOf(following), '', t('nextExercise', { title: titleOf(following) }));
}
