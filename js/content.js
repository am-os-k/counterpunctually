// Loads the texts and exercises, and knows their order and names.

import { load, link, el, fill, store, addressOf, pathHere, showsItem } from './page.js';
import { VOICES, FOUR } from './trio.js';

export const [ui, words, lessons, course, masters, speciesExercises, drills, tunes, intervals, bellermann, collection, onMelodies,
  words2, species2Fux, species2Drills, species2Melodies, words3, species3Fux, species3Drills, species3Melodies,
  words4, species4Fux, species4Drills, species4Melodies,
  words5, species5Fux, species5Drills, species5Melodies,
  trioWords, trioFux, trioMasters, trioOne, trioDrills, trioMelodies,
  trio2Words, trio2Fux, trio2One, trio2Drills, trio2Melodies,
  trio3Words, trio3Fux, trio3Bellermann, trio3One, trio3Drills, trio3Melodies,
  trio4Words, trio4Fux, trio4Bellermann, trio4One, trio4Drills, trio4Melodies,
  trio5Words, trio5Fux, trio5One, trio5Drills, trio5Melodies,
  faulty, faultyLines,
  quartetWords, quartetFux, quartetMasters, quartetOne, quartetDrills, quartetMelodies] = await Promise.all([
  'en/ui', 'en/species1', 'en/lessons', 'course', 'exercises/masters',
  'exercises/species1-fux', 'exercises/species1-drills', 'exercises/melody', 'exercises/intervals', 'exercises/species1-bellermann', 'exercises/melodies', 'exercises/species1-melodies',
  'en/species2', 'exercises/species2-fux', 'exercises/species2-drills', 'exercises/species2-melodies',
  'en/species3', 'exercises/species3-fux', 'exercises/species3-drills', 'exercises/species3-melodies',
  'en/species4', 'exercises/species4-fux', 'exercises/species4-drills', 'exercises/species4-melodies',
  'en/species5', 'exercises/species5-fux', 'exercises/species5-drills', 'exercises/species5-melodies',
  'en/trio', 'exercises/trio-fux', 'exercises/trio-masters', 'exercises/trio-one', 'exercises/trio-drills', 'exercises/trio-melodies',
  'en/trio2', 'exercises/trio2-fux', 'exercises/trio2-one', 'exercises/trio2-drills', 'exercises/trio2-melodies',
  'en/trio3', 'exercises/trio3-fux', 'exercises/trio3-bellermann', 'exercises/trio3-one', 'exercises/trio3-drills', 'exercises/trio3-melodies',
  'en/trio4', 'exercises/trio4-fux', 'exercises/trio4-bellermann', 'exercises/trio4-one', 'exercises/trio4-drills', 'exercises/trio4-melodies',
  'en/trio5', 'exercises/trio5-fux', 'exercises/trio5-one', 'exercises/trio5-drills', 'exercises/trio5-melodies',
  'en/albrechtsberger', 'exercises/albrechtsberger',
  'en/quartet', 'exercises/quartet-fux', 'exercises/quartet-masters', 'exercises/quartet-one', 'exercises/quartet-drills', 'exercises/quartet-melodies',
].map((name) => load(`content/${name}.json`)));

Object.assign(words.marks, lessons.marks);
Object.assign(words.reasons, lessons.reasons);
for (const part of ['marks', 'reasons', 'place', 'teacher']) Object.assign(words[part], words2[part], words3[part], words4[part], words5[part], trioWords[part], trio2Words[part], trio3Words[part], trio4Words[part], trio5Words[part], quartetWords[part]);
words.chord = trioWords.chord;

export const melodies = tunes.exercises.map((e) => ({ ...e, notes: tunes.tunes[e.tune] }));
const exercises = [...melodies, ...masters, ...intervals, ...speciesExercises, ...drills, ...bellermann, ...onMelodies, ...species2Fux, ...species2Drills, ...species2Melodies,
  ...species3Fux, ...species3Drills, ...species3Melodies,
  ...species4Fux, ...species4Drills, ...species4Melodies,
  ...species5Fux, ...species5Drills, ...species5Melodies,
  ...trioFux, ...trioMasters, ...trioOne, ...trioDrills, ...trioMelodies,
  ...trio2Fux, ...trio2One, ...trio2Drills, ...trio2Melodies,
  ...trio3Fux, ...trio3Bellermann, ...trio3One, ...trio3Drills, ...trio3Melodies,
  ...trio4Fux, ...trio4Bellermann, ...trio4One, ...trio4Drills, ...trio4Melodies,
  ...trio5Fux, ...trio5One, ...trio5Drills, ...trio5Melodies,
  ...faultyLines,
  ...quartetFux, ...quartetMasters, ...quartetOne, ...quartetDrills, ...quartetMelodies];
const pages = Object.entries(lessons.pages).map(([id, page]) => ({ id, reading: true, ...page }));
const everything = [...pages, ...exercises];

// The collection of melodies, for every subject. A page of studies gives each one its words.
// A second page can use the same ones to write against: then the words stay away and the exercises are linked.
export const studiesOf = (page) => (lessons.pages[page.studies]?.studies ?? page.studies ?? []).map((study) => ({
  ...study,
  items: study.items.map((item) => ({ ...item, ...collection.find((m) => m.id === item.melody), name: item.name })),
}));
const linesIn = { 1: [...speciesExercises, ...bellermann, ...onMelodies], 2: [...species2Fux, ...species2Melodies], 3: [...species3Fux, ...species3Melodies], 4: [...species4Fux, ...species4Melodies],
  5: [...species5Fux, ...species5Melodies], trio: [...trioFux, ...trioMelodies], trio2: [...trio2Fux, ...trio2Melodies],
  trio3: [...trio3Fux, ...trio3Bellermann, ...trio3Melodies], trio4: [...trio4Fux, ...trio4Bellermann, ...trio4Melodies],
  trio5: [...trio5Fux, ...trio5Melodies], quartet: [...quartetFux, ...quartetMelodies] };
for (const e of masters) linesIn[e.species].push(e); // exercises with an answer by Bellermann, Beethoven and others
// With more voices the melody can also stand in the middle, and it may have moved an octave to get there.
export const linesAgainst = ({ id, notes }, species) => (/^(trio|quartet)/.test(species)
  ? (/^trio/.test(species) ? VOICES : FOUR).map((firmus) => linesIn[species].find((e) => e.firmus === firmus && e.of === id))
  : ['above', 'below'].map((position) => linesIn[species].find((e) => e.position === position && e.cantus.join() === notes.join())));
export const byFux = [...speciesExercises, ...species2Fux, ...species3Fux, ...species4Fux, ...species5Fux, ...trioFux, ...trio2Fux, ...trio3Fux, ...trio3Bellermann, ...trio4Fux, ...trio4Bellermann, ...trio5Fux, ...quartetFux]; // what the lines with mistakes are made from

export const byId = (id) => everything.find((e) => e.id === id);

// The course: subjects, each with six steps. A step is a row of items: pages to read, and exercises.
// The last step, further practice, is one page that lists its exercises in groups.
export const subjects = course.map((subject) => {
  const text = lessons.subjects[subject.id];
  const made = { ...subject, ...text };
  made.steps = (subject.steps ?? []).map((step) => ({
    ...step, subject: made, title: lessons.steps[step.id], about: text.steps[step.id],
    items: (step.items ?? [step.page]).map(byId),
    groups: Object.entries(step.groups ?? {}).map(([id, items]) => {
      const all = items.map(byId);
      // A long group has a page of its own that leads to its exercises.
      return { title: lessons.pages[step.page].groups[id], items: all, page: all[0].reading ? all[0] : null };
    }),
  }));
  made.unfinished = made.steps.length > 0 && !made.steps.some((step) => step.page); // only the ideas so far
  return made;
});
export const steps = subjects.flatMap((subject) => subject.steps);
export const stepOf = (e) => steps.find((step) => [...step.items, ...step.groups.flatMap((g) => g.items)].includes(e));

// Each item has an address of its own: the one of its subject, and a name made from its id. Ids never change, so
// addresses don't either. "species1-ideas" is first-species/ideas, and "second-4" is second-species/mistake-4.
const nameOf = (id) => id.replace(/^(second|third|fourth|fifth|trio\d?|quartet)-(?=\d)/, 'mistake-').replace(/^(cantus|species\d|first|second|third|fourth|fifth|trio\d?|quartet|imitation|canon)-/, '');
for (const step of steps) for (const e of [...step.items, ...step.groups.flatMap((g) => g.items)]) e.address = `${step.subject.address}/${nameOf(e.id)}`;

// The path you follow with "Next": everything except the exercises for further practice.
export const path = steps.flatMap((step) => step.items);
export const inOrder = steps.flatMap((step) => [...step.items, ...step.groups.flatMap((g) => g.items)]);

export const isDone = (e) => store.get('done.' + e.id, false);
export const isStepDone = (step) => !step.page && step.items.every(isDone);

export const titleOfPage = (e) => `${titleOf(e)} · ${stepOf(e).subject.title} · ${ui.appName}`;

// The item that an address belongs to. One that has moved to another subject is found by its name.
export function byAddress(address) {
  const path = address.replace(/(\.html|\/)$/, '');
  const name = path.split('/').pop();
  const same = inOrder.filter((e) => e.address.split('/').pop() === name);
  return inOrder.find((e) => e.address === path) ?? byId(name) ?? (same.length === 1 ? same[0] : undefined);
}

// The item this page was opened for, or the other one if it isn't one for this page.
export async function openItem(fits, other) {
  const old = [...new URLSearchParams(location.search).values()].map(byId).find(Boolean); // lesson.html?lesson=cantus-ideas
  const wanted = old ?? byAddress(pathHere());
  const item = wanted && fits(wanted) ? wanted : other;
  store.set('last', item.id);
  await showsItem(item.id, item.address);
  return item;
}

// Where a rule is explained: the page and the place on it. An exercise looks in its own subject first,
// then in the ones before it, because many rules are shared, and last in the ones after it.
export function ruleLink(mark, e) {
  const place = (item) => subjects.indexOf(stepOf(item)?.subject);
  const own = place(e);
  const far = (page) => (place(page) <= own ? own - place(page) : 100);
  const order = [...pages].sort((a, b) => far(a) - far(b));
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
  if (e.list) return t('listedTitle', { by: e.lineBy, position: ui.positions[e.right.position] });
  if (e.changes) return t('drillTitle');
  if (e.blank === 'all') return t('ownTitle', { mode: ui.modeNames[e.notes[0][0]] });
  if (e.blank) return t('fillTitle', { mode: ui.modeNames[e.notes[0][0]] });
  const mode = e.name ?? ui.modeNames[e.final];
  const byWhom = (title) => (e.answerBy ? t('answerTitle', { title, by: [e.answerBy, e.number].filter(Boolean).join(' ') }) : title);
  const voice = (name) => [...ui.voiceNames, ...ui.fourVoiceNames][[...VOICES, ...FOUR].indexOf(name)];
  if (e.voices && e.write.length === 1) return byWhom(t('trioOneTitle', { mode, voice: voice(e.write[0]) }));
  if (e.voices?.fourth && e.write.length === 2) return byWhom(t('quartetTwoTitle', { mode, voice: voice(e.write[0]), other: voice(e.write[1]) }));
  if (e.moving && (e.figure || e.answerBy)) return byWhom(t({ 3: 'trioQuartersTitle', 4: 'trioHeldTitle', 5: 'trioFloridTitle' }[e.trio] ?? 'trioHalvesTitle', { mode, voice: voice(e.moving) }));
  if (e.voices) return t('trioTitle', { mode, voice: voice(e.firmus) });
  return byWhom(t('exerciseTitle', { mode, position: ui.positions[e.position] }));
}

// What comes after this item, as a button. After the last step of a subject, a word about what you can do now.
export function onward(e, className = 'button main') {
  const step = stepOf(e);
  const here = path.indexOf(e);
  const list = step.groups.find((g) => g.page && g.page !== e && g.items.includes(e))?.page;
  if (list) return [link(addressOf(list), className, t(list.faulty ? 'backToLines' : 'backToMelodies'))];
  if (here < 0) return [link(addressOf(byId(step.page)), className, t('backToMore'))]; // further practice
  const next = path[here + 1];
  const after = next && stepOf(next);
  if (after === step) return [link(addressOf(next), className, t('nextItem'))];
  if (after && after.id !== 'more' && after.subject === step.subject) return [link(addressOf(next), className, t('nextStep', { step: after.title }))];
  if (step.subject.unfinished && !next) return [link('./', className, t('toFirstPage'))];
  if (step.page || step.subject.unfinished) return next ? [link(addressOf(next), className, t('nextSubject', { title: after.subject.title }))] : [];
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
