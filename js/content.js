// Loads the texts and exercises, and knows their order and names.

import { load, link, el, fill, store, addressOf, pathHere, showsItem } from './page.js';
import { VOICES, FOUR } from './trio.js';
import { read } from './imitation.js';
import { answerOf, roundOf, partOf, wholeOf } from './fugue.js';
import { interval, pretty } from './music.js';
import { practice, placesFor, placeOf, isAgainst } from './practice.js';
import { myMelodies, noClose } from './mine.js';
import { works, workOf, exercisesOf } from './works.js';

export const [ui, words, lessons, course, masters, speciesExercises, drills, tunes, intervals, bellermann, collection,
  words2, species2Fux, species2Drills, words3, species3Fux, species3Drills,
  words4, species4Fux, species4Drills,
  words5, species5Fux, species5Drills,
  trioWords, trioFux, trioMasters, trioOne, trioDrills,
  trio2Words, trio2Fux, trio2One, trio2Drills,
  trio3Words, trio3Fux, trio3Bellermann, trio3One, trio3Drills,
  trio4Words, trio4Fux, trio4Bellermann, trio4One, trio4Drills,
  trio5Words, trio5Fux, trio5One, trio5Drills,
  faulty, faultyLines, historicalDrills,
  quartetWords, quartetFux, quartetMasters, quartetOne, quartetDrills,
  quartet2Fux, quartet2One, quartet2Drills,
  quartetBellermann, quartet3Fux, quartet3One, quartet3Drills,
  quartet4Fux, quartet4One, quartet4Drills,
  quartet5Fux, quartet5One, quartet5Drills,
  imitationWords, imitations, imitationDrills,
  fugueWords, fugueThemes, fugues, fugueDrills,
  fugue3Words, fugues3, fugue3Drills, fugues4, fugue4Drills,
  swapWords, swaps, swapDrills,
  canonWords, canons, canonDrills,
  ruleSources, harmonyWords, figuredBach, figuredOne, figuredDrills, figured2Bach, figured2One, figured2Drills, middleBach, middleOne, middleDrills, bassBach, bassOne, bassDrills] = await Promise.all([
  'en/ui', 'en/species1', 'en/lessons', 'course', 'exercises/masters',
  'exercises/species1-fux', 'exercises/species1-drills', 'exercises/melody', 'exercises/intervals', 'exercises/species1-bellermann', 'exercises/melodies',
  'en/species2', 'exercises/species2-fux', 'exercises/species2-drills',
  'en/species3', 'exercises/species3-fux', 'exercises/species3-drills',
  'en/species4', 'exercises/species4-fux', 'exercises/species4-drills',
  'en/species5', 'exercises/species5-fux', 'exercises/species5-drills',
  'en/trio', 'exercises/trio-fux', 'exercises/trio-masters', 'exercises/trio-one', 'exercises/trio-drills',
  'en/trio2', 'exercises/trio2-fux', 'exercises/trio2-one', 'exercises/trio2-drills',
  'en/trio3', 'exercises/trio3-fux', 'exercises/trio3-bellermann', 'exercises/trio3-one', 'exercises/trio3-drills',
  'en/trio4', 'exercises/trio4-fux', 'exercises/trio4-bellermann', 'exercises/trio4-one', 'exercises/trio4-drills',
  'en/trio5', 'exercises/trio5-fux', 'exercises/trio5-one', 'exercises/trio5-drills',
  'en/albrechtsberger', 'exercises/albrechtsberger', 'exercises/historical-drills',
  'en/quartet', 'exercises/quartet-fux', 'exercises/quartet-masters', 'exercises/quartet-one', 'exercises/quartet-drills',
  'exercises/quartet2-fux', 'exercises/quartet2-one', 'exercises/quartet2-drills',
  'exercises/quartet-bellermann', 'exercises/quartet3-fux', 'exercises/quartet3-one', 'exercises/quartet3-drills',
  'exercises/quartet4-fux', 'exercises/quartet4-one', 'exercises/quartet4-drills',
  'exercises/quartet5-fux', 'exercises/quartet5-one', 'exercises/quartet5-drills',
  'en/imitation', 'exercises/imitation', 'exercises/imitation-drills',
  'en/fugue2', 'exercises/fugue2-themes', 'exercises/fugue2', 'exercises/fugue2-drills',
  'en/fugue3', 'exercises/fugue3', 'exercises/fugue3-drills', 'exercises/fugue4', 'exercises/fugue4-drills',
  'en/swap', 'exercises/swap', 'exercises/swap-drills',
  'en/canon', 'exercises/canon', 'exercises/canon-drills',
  'en/rule-sources', 'en/harmony', 'exercises/figured-bach', 'exercises/figured-one', 'exercises/figured-drills',
  'exercises/figured2-bach', 'exercises/figured2-one', 'exercises/figured2-drills',
  'exercises/middle-bach', 'exercises/middle-one', 'exercises/middle-drills',
  'exercises/bass-bach', 'exercises/bass-one', 'exercises/bass-drills',
].map((name) => load(`content/${name}.json`)));

Object.assign(words.marks, lessons.marks);
Object.assign(words.reasons, lessons.reasons);
for (const part of ['marks', 'reasons', 'place', 'teacher']) Object.assign(words[part], words2[part], words3[part], words4[part], words5[part], trioWords[part], trio2Words[part], trio3Words[part], trio4Words[part], trio5Words[part], quartetWords[part], imitationWords[part], fugueWords[part], fugue3Words[part], swapWords[part], canonWords[part], harmonyWords[part]);
words.chord = trioWords.chord;
words.asked = harmonyWords.asked;

// Whose rule it is: an author with the page, or in a whole sentence where no author states it. A mark without a rule has none.
export const ruleSource = (id) => ruleSources.kinds[ruleSources.marks[id]] ?? ruleSources.marks[id];

// The exercises with a whole answer by an old teacher, for each kind of exercise (see practice.js).
const against = (kind, list) => list.filter((e) => (e.species ?? e.trio ?? 1) === kind);
const fourBy = (species) => quartetBellermann.filter((e) => e.trio === species); // Bellermann's own in four voices
export const answered = {
  1: [...speciesExercises, ...against(1, masters)], 2: [...species2Fux, ...against(2, masters)], 3: [...species3Fux, ...against(3, masters)],
  4: [...species4Fux, ...against(4, masters)], 5: [...species5Fux, ...against(5, masters)],
  swap: swaps,
  trio: [...trioFux, ...against(1, trioMasters)], trio2: [...trio2Fux, ...against(2, trioMasters)], trio3: [...trio3Fux, ...trio3Bellermann, ...against(3, trioMasters)],
  trio4: [...trio4Fux, ...trio4Bellermann, ...against(4, trioMasters)], trio5: [...trio5Fux, ...against(5, trioMasters)],
  quartet: [...quartetFux, ...quartetMasters], quartet2: quartet2Fux, quartet3: [...quartet3Fux, ...fourBy(3)], quartet4: [...quartet4Fux, ...fourBy(4)], quartet5: [...quartet5Fux, ...fourBy(5)],
};
// The ones that questions can be made from: they break no rule, and in two voices the second and third species ones have the usual lengths.
export const heard = Object.fromEntries(Object.entries(answered).map(([kind, list]) => [kind, list.filter((e) => !e.keeps && !(e.rhythm && (e.species === 2 || e.species === 3)))]));
// What there is to write against each melody of the collection where they have none. Bellermann gives five of his melodies without one.
// Your own melodies come after them, in the same way.
export const mine = myMelodies();
const onMelodies = Object.fromEntries(Object.keys(answered).map((kind) => [kind, [collection, mine].flatMap((list) => practice(kind, list, kind === '1' ? [...answered[1], ...bellermann] : answered[kind]))]));

// In imitation you write the second voice against the first, and in some pieces both voices after the opening.
const followed = imitations.map((e) => ({ ...e, write: [e.leads === 'upper' ? 'lower' : 'upper'] }));
const imitated = [...followed, ...imitations.filter((e) => e.both).map((e) => ({ ...e, id: `${e.id}-both` }))];

// Of a fugue you answer the theme, write one round, or write the whole piece. A round with "asIs" closes in a way that our rules don't
// know, so it is only heard in the whole piece.
const rounds = fugues.flatMap((piece) => piece.rounds.flatMap((round, i) => (round.asIs ? [] : [{ piece, number: i + 1 }])));
const fugueRounds = rounds.map(({ piece, number }) => roundOf(piece, number));
const fugal = [...fugueThemes.map(answerOf), ...fugueRounds, ...rounds.map(({ piece, number }) => roundOf(piece, number, 'both')), ...fugues.map(wholeOf)];
// With three or four voices you write one voice in a part of a fugue, or all of them, or the whole piece.
const inParts = [...fugues3, ...fugues4], partsOf = (write) => inParts.flatMap((piece) => piece.parts.map((_, i) => partOf(piece, i + 1, write)));
const fugueParts = partsOf();
fugal.push(...fugueParts, ...partsOf('all'), ...inParts.map(wholeOf));

// Lines of Bach's chorales over a figured bass, and without figures. In some you add only one voice, and the other three are his.
const bach = [...figuredBach, ...figured2Bach, ...middleBach, ...bassBach];
const chorales = [...bach, ...[...figuredOne, ...figured2One, ...middleOne, ...bassOne].map((e) => ({ ...bach.find((whole) => whole.id === e.of), ...e }))];

export const melodies = tunes.exercises.map((e) => ({ ...e, notes: tunes.tunes[e.tune] }));
export const exercises = [...melodies, ...masters, ...intervals, ...speciesExercises, ...drills, ...bellermann, ...species2Fux, ...species2Drills,
  ...species3Fux, ...species3Drills,
  ...species4Fux, ...species4Drills,
  ...species5Fux, ...species5Drills,
  ...trioFux, ...trioMasters, ...trioOne, ...trioDrills,
  ...trio2Fux, ...trio2One, ...trio2Drills,
  ...trio3Fux, ...trio3Bellermann, ...trio3One, ...trio3Drills,
  ...trio4Fux, ...trio4Bellermann, ...trio4One, ...trio4Drills,
  ...trio5Fux, ...trio5One, ...trio5Drills,
  ...faultyLines, ...historicalDrills,
  ...quartetFux, ...quartetMasters, ...quartetOne, ...quartetDrills,
  ...quartet2Fux, ...quartet2One, ...quartet2Drills,
  ...quartet3Fux, ...quartet3One, ...quartet3Drills,
  ...quartet4Fux, ...quartet4One, ...quartet4Drills,
  ...quartet5Fux, ...quartet5One, ...quartet5Drills,
  ...quartetBellermann,
  ...imitated, ...imitationDrills,
  ...fugal, ...fugueDrills, ...fugue3Drills, ...fugue4Drills,
  ...swaps, ...swapDrills,
  ...canons, ...canonDrills,
  ...chorales, ...figuredDrills, ...figured2Drills, ...middleDrills, ...bassDrills,
  ...Object.values(onMelodies).flat()];
const pages = Object.entries(lessons.pages).map(([id, page]) => ({ id, reading: true, ...page }));
const pieces = works().flatMap(exercisesOf); // what you write yourself from the first note to the last
const everything = [...pages, ...exercises, ...pieces];

// The collection of melodies, for every subject. A page of studies gives each one its words.
// A second page can use the same ones to write against: then the words stay away and the exercises are linked.
export const studiesOf = (page) => (lessons.pages[page.studies]?.studies ?? page.studies ?? []).map((study) => ({
  ...study,
  items: study.items.map((item) => ({ ...item, ...collection.find((m) => m.id === item.melody), name: item.name })),
}));
// The exercises with this melody on a page like "Write against any melody": for each place the ones with an answer, and
// otherwise the one without.
export const linesAgainst = (melody, kind) => placesFor(kind).flatMap((place) => {
  const here = (e) => placeOf(e) === place && isAgainst(melody, e);
  const old = answered[kind].filter(here);
  return old.length ? old.map((e) => ({ e, by: e.answerBy ?? (/bellermann/.test(e.id) ? 'Bellermann' : 'Fux') })) : [...onMelodies[kind], ...(kind === 1 ? bellermann : [])].filter(here).map((e) => ({ e }));
});

export const byFux = [...speciesExercises, ...species2Fux, ...species3Fux, ...species4Fux, ...species5Fux, ...trioFux, ...trio2Fux, ...trio3Fux, ...trio3Bellermann, ...trio4Fux, ...trio4Bellermann, ...trio5Fux, ...quartetFux, ...quartet2Fux, ...quartet3Fux, ...quartet4Fux, ...quartet5Fux, ...followed, ...fugueRounds, ...fugueParts, ...swaps, ...canons, ...bach]; // what the lines with mistakes are made from

const find = (id) => everything.find((e) => e.id === id);

// The course: subjects, each with six steps. The ones with a "branch" are beside the main path, and tools/build.mjs leaves out
// the ones with "betaOnly" when it makes the live version. First species has one more, with questions, and the other species have one with questions by ear. A step is a row of items: pages to read, and exercises.
// The last step, further practice, is one page that lists its exercises in groups.
//
// A step has "all" its items, and "items": the ones on the way through the course that you chose (see chosenPath below).
// course.json lists under "items" what the full path asks for, under "short" what the short one keeps of them, and under
// "more" what comes first after "One more".
export const isDone = (e) => store.get('done.' + e.id, false);
export const subjects = course.map((subject) => {
  const text = lessons.subjects[subject.id];
  const made = { ...subject, ...text };
  made.steps = (subject.steps ?? []).map((step) => ({
    ...step, subject: made, title: text.names?.[step.id] ?? lessons.steps[step.id], about: text.steps[step.id],
    all: (step.items ?? [step.page]).map(find),
    groups: Object.entries(step.groups ?? {}).map(([id, items]) => {
      const first = find(items[0]);
      const all = first.reading && first.write ? [first, ...onMelodies[first.write]] : items.map(find); // that page brings its own exercises
      // A long group has a page of its own that leads to its exercises.
      return { title: lessons.pages[step.page].groups[id], items: all, page: all[0].reading ? all[0] : null };
    }),
  }));
  made.unfinished = made.steps.length > 0 && !made.steps.some((step) => step.page); // only the ideas so far
  return made;
});
export const steps = subjects.flatMap((subject) => subject.steps);
const itemsOf = (step) => [...step.all, ...step.groups.flatMap((g) => g.items)];
const placed = new Map(steps.flatMap((step) => itemsOf(step).map((e) => [e, step])));

// How much of the course you chose on the first page: 'read' (ideas, rules and real music), 'short' (a few exercises
// as well) or 'full'. With "knowsTheory" the ideas and rules stay away from your way. Nothing is ever locked.
export const PATHS = ['read', 'short', 'full'];
const begun = [...placed.keys()].some(isDone);
export const chosenPath = () => store.get('path') ?? (begun ? 'full' : 'short');
export const knowsTheory = () => chosenPath() !== 'read' && store.get('knowsTheory', false);
// Someone new who finishes something without having chosen keeps the short path, which is the one that was offered.
if (!begun && !store.get('path')) {
  globalThis.addEventListener?.('cc-changed', (e) => {
    if (e.detail.key.startsWith('done.') && !store.get('path')) store.set('path', 'short');
  });
}
// Real music counts on the full path. On the others you are asked at the first piece: true, false, or null before that.
export const wantsReal = () => (chosenPath() === 'full' ? true : store.get('realMusic', null));
export const isSkipped = (e) => chosenPath() !== 'full' && !isDone(e) && store.get('skipped.' + e.id, false);
const READING = ['ideas', 'examples'], ALWAYS = [...READING, 'more'];
function onWay(step) {
  const way = chosenPath();
  if (knowsTheory() && READING.includes(step.id)) return [];
  if (step.id === 'real') return wantsReal() === false ? [] : step.all;
  if (ALWAYS.includes(step.id) || way === 'full') return step.all;
  if (way === 'read') return [];
  // A subject that has no choice of exercises yet gives one of each: the first mistake, the first line to write and,
  // in the test, the line against an old melody.
  if (!step.subject.steps.some((s) => s.short)) {
    if (step.id === 'mistakes' || step.id === 'practice') return step.all.slice(0, 1);
    return step.id === 'test' ? [step.all.at(-2) ?? step.all[0]] : [];
  }
  return step.all.filter((e) => step.short?.includes(e.id));
}
for (const step of steps) step.items = onWay(step);
// A piece belongs to the page where you began it. One from a newer version can come from a page that isn't here.
for (const e of pieces) {
  const step = placed.get(find(e.item));
  if (step) placed.set(e, step);
  e.address = 'exercise.html?exercise=' + e.id;
}
export const stepOf = (e) => placed.get(e);
export const byId = (id) => { const e = find(id); return placed.has(e) ? e : undefined; }; // not what the course leaves out

// Each item has an address of its own: the one of its subject, and a name made from its id. Ids never change, so
// addresses don't either. "species1-ideas" is first-species/ideas, and "second-4" is second-species/mistake-4.
const nameOf = (id) => id.replace(/^(second|third|fourth|fifth|trio\d?|quartet\d?|imitation|fugue\d?|swap|canon|figured\d?|middle|bass)-(?=\d)/, 'mistake-').replace(/^(cantus|species\d|first|second|third|fourth|fifth|trio\d?|quartet\d?|imitation|fugue\d?|swap|figured\d?|middle|bass|canon)-/, '');
for (const step of steps) for (const e of itemsOf(step)) e.address = e.mine ? 'exercise.html?exercise=' + e.id : `${step.subject.address}/${nameOf(e.id)}`; // only this device knows your own

// The path you follow with "Next": everything except the exercises for further practice. Each side branch has a path of its own.
export const pathOf = (branch) => steps.filter((step) => step.subject.branch === branch).flatMap((step) => step.items);
export const path = pathOf(undefined);
export const inOrder = steps.flatMap(itemsOf);

// Where a step begins: its first item that isn't done yet, also when it isn't on your way.
export const beginOf = (step) => {
  const list = step.items.length ? step.items : step.all;
  return list.find((e) => !isDone(e)) ?? list[0];
};
export const isStepDone = (step) => !step.page && step.items.length > 0 && step.items.every(isDone);
// A subject is finished when its steps are. Further practice is never finished, so it doesn't count. Real music counts once you
// have it on your path, except where you skipped it or had finished the subject before you added it.
const realCounts = (step) => wantsReal() === true && !step.items.every(isSkipped) && !(chosenPath() !== 'full' && store.get('realLater', []).includes(step.subject.id));
export const counted = (subject) => subject.steps.filter((step) => !step.page && step.items.length > 0 && (step.id !== 'real' || realCounts(step)));
// Everything but the real music is done: time to offer more.
const practised = (subject) => counted(subject).some((s) => s.id !== 'real') && counted(subject).every((s) => s.id === 'real' || isStepDone(s));
// Turned on from the first page, real music leaves what you had finished as it is.
export function setRealMusic(on) {
  if (on) store.set('realLater', subjects.filter(isFinished).filter((s) => !s.steps.some((step) => step.id === 'real' && isStepDone(step))).map((s) => s.id));
  store.set('realMusic', on);
}
export const isFinished = (subject) => counted(subject).length > 0 && counted(subject).every(isStepDone);
// The mixed review opens once this many are finished, on the main path.
export const REVIEW_NEEDS = 2;
export const finishedSubjects = () => subjects.filter((s) => !s.branch && s.steps.length > 0 && !s.unfinished && isFinished(s));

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
  store.set('last', item.item ?? item.id); // for a piece of your own, the page where you began it
  await showsItem(item.item ?? item.id, item.address);
  return item;
}

// Where a rule is explained: the page and the place on it. An exercise looks in its own subject first,
// then in the ones before it, because many rules are shared, and last in the ones after it.
export function ruleLink(mark, e) {
  const place = (item) => subjects.indexOf(stepOf(item)?.subject);
  const own = place(e);
  const far = (page) => (place(page) <= own ? own - place(page) : 100);
  const order = pages.filter(stepOf).sort((a, b) => far(a) - far(b));
  for (const page of order) {
    const rule = page.rules?.find((r) => r.marks.includes(mark));
    if (rule) return link(`${addressOf(page)}#${rule.id}`, 'rule-link', t('seeRule'));
  }
  return null;
}

// A sentence from ui.json, with {names} filled in.
export const t = (key, values) => fill(ui[key], values);

// Why first species can't close against a melody of your own. clash: from noClose in mine.js.
export const noCloseText = ({ note, raised }) => t('mineNoClose', { note: pretty(note), raised: pretty(raised) });

const nameOfVoice = (name) => [...ui.voiceNames, ...ui.fourVoiceNames][[...VOICES, ...FOUR].indexOf(name)];
export function titleOf(e) {
  if (e.reading) return e.title;
  if (e.quiz) return lessons.quiz.titles[e.quiz] + (e.byEar ? ', ' + lessons.quiz.byEar : '');
  if (e.piece) {
    if (e.name && !e.next) return e.name;
    return t(e.next ? 'pieceCantusTitle' : e.kind === 'canon' ? 'pieceCanonTitle' : e.open && e.imitation ? (e.kind === 'imitation' ? 'pieceImitationTitle' : 'pieceFugueTitle') : e.open ? 'pieceFreeTitle' : e.blank ? 'ownTitle' : e.voices ? 'pieceVoicesTitle' : 'pieceTitle', { mode: ui.modeNames[e.final], position: ui.positions[e.position], voice: [...ui.voiceNames, ...ui.fourVoiceNames][[...VOICES, ...FOUR].indexOf(e.firmus)] });
  }
  if (e.list) return t('listedTitle', { by: e.lineBy, position: ui.positions[e.right.position] });
  if (e.changes) return t('drillTitle');
  if (e.blank === 'all') return t('ownTitle', { mode: ui.modeNames[e.notes[0][0]] });
  if (e.blank) return t('fillTitle', { mode: ui.modeNames[e.notes[0][0]] });
  if (e.fugue) {
    const { alone, round, last, whole } = e.fugue;
    if (Object.keys(e.voices).length > 2 && !whole) {
      const title = t(last ? 'fuguePartEnds' : round === 1 ? 'fuguePartBegins' : 'fuguePartMiddle', { mode: ui.modeNames[e.final], voice: e.write ? t('fuguePartVoice', { voice: nameOfVoice(e.write[0]) }) : t('fuguePartVoices') });
      return t('answerTitle', { title, by: [e.answerBy, e.number].filter(Boolean).join(' ') });
    }
    const key = alone ? 'fugueAnswerTitle' : whole ? 'fugueWholeTitle' : last ? 'fugueLastTitle' : round === 1 ? 'fugueFirstTitle' : 'fugueSecondTitle';
    return t('answerTitle', { title: t(key, { mode: ui.modeNames[e.final] }) + (alone || whole || e.write ? '' : t('fugueBoth')), by: [e.answerBy, e.number].filter(Boolean).join(' ') });
  }
  if (e.imitation) {
    const [a, b] = [e.voices[e.leads], e.voices[e.leads === 'upper' ? 'lower' : 'upper']].map((voice) => read(voice).find((r) => r.n).n);
    const at = e.interval === 'inversion' ? t('followInverted') : a.midi === b.midi ? t('followUnison') : t(b.midi > a.midi ? 'followAbove' : 'followBelow', { number: words.number[interval(a, b).number] });
    if (e.canon) return t('answerTitle', { title: t(e.canon.to ? 'canonJoinTitle' : 'canonTitle', { at }), by: e.answerBy });
    return t('answerTitle', { title: e.write ? at[0].toUpperCase() + at.slice(1) : t('followBothTitle', { at }), by: [e.answerBy, e.number].filter(Boolean).join(' ') });
  }
  if (e.figures && e.write.includes('fourth')) return t(e.write.length === 1 ? 'choraleBassTitle' : 'choraleAllTitle', e);
  if (e.figures) return t(e.write.length === 1 ? 'choraleOneTitle' : 'choraleTitle', { ...e, voice: ui.fourVoiceNames[FOUR.indexOf(e.write[0])] });
  const mode = e.name ?? ui.modeNames[e.final];
  if (e.mine && !e.voices) return t('mineTitle', { mode, position: ui.positions[e.position] });
  const byWhom = (title) => (e.answerBy ? t('answerTitle', { title, by: [e.answerBy, e.number].filter(Boolean).join(' ') }) : title);
  if (e.voices && e.write.length === 1) return byWhom(t('trioOneTitle', { mode, voice: nameOfVoice(e.write[0]) }));
  if (e.voices?.fourth && e.write.length === 2) return byWhom(t('quartetTwoTitle', { mode, voice: nameOfVoice(e.write[0]), other: nameOfVoice(e.write[1]) }));
  if (e.moving && (e.figure || e.answerBy)) return byWhom(t({ 3: 'trioQuartersTitle', 4: 'trioHeldTitle', 5: 'trioFloridTitle' }[e.trio] ?? 'trioHalvesTitle', { mode, voice: nameOfVoice(e.moving) }));
  if (e.voices) return t(e.mine ? 'mineTrioTitle' : 'trioTitle', { mode, voice: nameOfVoice(e.firmus) });
  return byWhom(t('exerciseTitle', { mode, position: ui.positions[e.position] }));
}

// Who wrote the answer of an exercise, and where it stands.
export const sourceOfAnswer = (e) => (e.answerBy ? t(e.book ? 'answerByIn' : 'answerBy', e) : t('exerciseSource', e));

// "One more": what there is of the same kind as the items of a step, besides the ones that the step asks for.
const ALIKE = {
  questions: ['questions'], find: ['find'], ear: ['ear'], mistakes: ['mistakes'],
  practice: ['fill', 'write', 'fux', 'bellermann', 'masters', 'answers', 'one'],
};
export function extrasOf(step) {
  if (!ALIKE[step.id]) return [];
  const further = step.subject.steps.find((s) => s.page);
  const groupIds = Object.keys(course.find((s) => s.id === step.subject.id).steps.find((s) => s.page)?.groups ?? {});
  const alike = ALIKE[step.id].flatMap((id) => further?.groups[groupIds.indexOf(id)]?.items ?? []);
  const list = [...step.all.filter((e) => !step.items.includes(e)), ...(step.more ?? []).map(find), ...alike];
  return [...new Set(list)].filter((e) => !e.mine && !step.items.includes(e) && !e.studies && !e.list);
}
const mainStepsOf = (subject) => subject.steps.filter((s) => !s.page);

// The button for one more, if there is one left to do.
function oneMore(step, e) {
  const other = extrasOf(step).find((x) => x !== e && !isDone(x));
  if (!other) return [];
  const node = link(addressOf(other), 'button more', ui.oneMore);
  node.dataset.short = ui.oneMore;
  return [node];
}

// Extra passes. A pass is a small set that is put together when you start it, from what you haven't done by then, and "Next"
// leads through it. It is kept under "pass.<subject>", or "pass.all" for one across all sections.
const PASS_SIZE = { questions: 1, find: 1, ear: 1, mistakes: 2, practice: 2 };
const exerciseSteps = (subject) => mainStepsOf(subject).filter((s) => PASS_SIZE[s.id] || s.id === 'test');
const shuffle = (list) => list.map((e) => [Math.random(), e]).sort((a, b) => a[0] - b[0]).map(([, e]) => e);

// What the next pass through these subjects would be, or nothing. "rest": what your path left out of them.
// "new": more of each kind. "repeat": when there is nothing new, some that you did before.
export function passFor(list) {
  const rest = list.length === 1 && chosenPath() !== 'full'
    ? exerciseSteps(list[0]).flatMap((s) => s.all).filter((e) => !isDone(e)) : [];
  if (rest.length) return { kind: 'rest', ids: rest.map((e) => e.id) };
  const pick = (done) => Object.entries(PASS_SIZE).flatMap(([id, size]) => {
    const all = [...new Set(list.flatMap((subject) => exerciseSteps(subject).filter((s) => s.id === id).flatMap((s) => [...s.all, ...extrasOf(s)])))].filter((e) => isDone(e) === done);
    return (list.length > 1 || done ? shuffle(all) : all).slice(0, size);
  });
  const fresh = pick(false);
  if (fresh.length) return { kind: 'new', ids: fresh.map((e) => e.id) };
  const old = pick(true);
  return old.length ? { kind: 'repeat', ids: old.map((e) => e.id) } : null;
}

// "2 mistakes, 2 lines to write"
export function whatIsIn(ids) {
  const kinds = ids.map((id) => {
    const e = find(id), step = stepOf(e);
    const home = mainStepsOf(step.subject).find((s) => s.all.includes(e) || extrasOf(s).includes(e)) ?? step;
    return home.id === 'test' ? (e.changes || e.list ? 'mistakes' : 'practice') : home.id;
  });
  return Object.keys(PASS_SIZE).map((kind) => {
    const count = kinds.filter((k) => k === kind).length;
    return count ? t(count === 1 ? 'passOne' : 'passMany', { count, what: ui.passKinds[kind][count === 1 ? 0 : 1] }) : '';
  }).filter(Boolean).join(', ');
}

// The button that starts a pass through one subject, or across all of them, with a line on what is in it.
export function passOffer(list, className = 'button more') {
  const pass = passFor(list);
  if (!pass) return [];
  const key = 'pass.' + (list.length === 1 ? list[0].id : 'all');
  const n = (store.get(key)?.n ?? 0) + (pass.kind === 'rest' ? 0 : 1);
  const label = pass.kind === 'rest' ? ui.passRest : pass.kind === 'repeat' ? ui.passRepeat : n === 1 ? ui.passSecond : ui.passAnother;
  const node = link(addressOf(find(pass.ids[0])), className, label);
  node.dataset.short = label;
  node.addEventListener('click', () => store.set(key, { ids: pass.ids, n, repeat: pass.kind === 'repeat' }));
  return [node, el('p', 'soft pass-about', (pass.kind === 'repeat' ? ui.passNothingNew + ' ' : '') + whatIsIn(pass.ids))];
}

// The pass that this item is part of, and what comes after it there. "next" is missing at its end.
function inPass(e) {
  for (const key of [stepOf(e).subject.id, 'all']) {
    const pass = store.get('pass.' + key), at = pass?.ids.indexOf(e.id) ?? -1;
    if (at < 0) continue;
    const open = pass.ids.filter((id) => id !== e.id && byId(id) && !isDone(byId(id)));
    if (pass.repeat) return { next: byId(pass.ids[at + 1]) };
    if (open.length || at === pass.ids.length - 1) return { next: byId(open.find((id) => pass.ids.indexOf(id) > at) ?? open[0]) };
  }
  return null;
}

// What comes after this item, as a button. After the last step of a subject, a word about what you can do now.
export function onward(e, className = 'button main') {
  if (e.next) { // the cantus firmus of a piece of your own: then come the other voices
    const line = exercisesOf(workOf(e.piece)).find((other) => other.id === e.next);
    if (!line || noClose(line)) return [];
    const add = link('exercise.html?exercise=' + e.next, className, t(line.voices ? 'pieceOthers' : 'pieceSecond'));
    add.dataset.short = t(line.voices ? 'pieceOthers' : 'pieceSecondShort');
    return [add];
  }
  if (e.piece) return onward(find(e.item), className);
  const step = stepOf(e), { branch } = step.subject;
  const path = pathOf(branch);
  let here = path.indexOf(e);
  const pass = inPass(e);
  if (pass) {
    if (pass.next) return [link(addressOf(pass.next), className, t('nextItem'))];
    const after = steps.find((s) => s.items.length && s.subject.branch === branch && steps.indexOf(s) > steps.indexOf(step) && s.subject !== step.subject)?.subject;
    return [
      el('p', 'finished', ui.passDone),
      after ? link(addressOf(after.steps.find((s) => s.items.length).items[0]), className, t('nextSubject', { title: after.title })) : link('./', className, t('toFirstPage')),
      ...passOffer([step.subject]),
    ];
  }
  const list = step.groups.find((g) => g.page && g.page !== e && g.items.includes(e))?.page;
  if (list) {
    const back = link(addressOf(list) + (e.mine ? '#own-melodies' : ''), className, t(list.faulty ? 'backToLines' : 'backToMelodies'));
    back.dataset.short = t('backShort');
    return [back];
  }
  // Off your way, but one of a step's own or one more of its kind: then on from where that step stands.
  const home = here < 0 ? mainStepsOf(step.subject).find((s) => s.all.includes(e) || extrasOf(s).includes(e)) : step;
  if (here < 0) {
    if (!home) return [link(addressOf(byId(step.page)), className, t('backToMore'))]; // further practice
    const order = steps.filter((s) => s.subject.branch === branch);
    const before = order.slice(0, order.indexOf(home) + 1).flatMap((s) => s.items);
    here = before.length - 1;
    const rest = here < 0 ? [link(addressOf(path[0]), className, t('nextItem'))] : goOn(path[here], here);
    return [...rest, ...oneMore(home, e)];
  }
  const last = !step.items.includes(path[here + 1]);
  return [...goOn(e, here), ...(last ? oneMore(step, e) : [])];

  function goOn(at, i) {
  const step = stepOf(at);
  const next = path[i + 1];
  const after = next && stepOf(next);
  if (after === step) return [link(addressOf(next), className, t('nextItem'))];
  if (after && after.id !== 'more' && after.subject === step.subject) return [link(addressOf(next), className, t('nextStep', { step: after.title }))];
  if (!next) return [link('./', className, t('toFirstPage'))];
  if (step.page || step.subject.unfinished) return next ? [link(addressOf(next), className, t('nextSubject', { title: after.subject.title }))] : [];
  // The test is done.
  const subject = steps.find((s) => s.items.length && s.subject.branch === branch && s.subject !== step.subject && steps.indexOf(s) > steps.indexOf(step))?.subject;
  // Then comes further practice.
  const tested = step.id === 'real' ? step.subject.steps[step.subject.steps.indexOf(step) - 1] : step;
  const finished = tested.items.every(isDone);
  return [
    finished ? el('p', 'finished', step.subject.done) : null,
    subject ? link(addressOf(subject.steps.find((s) => s.items.length).items[0]), className, t('nextSubject', { title: subject.title })) : null,
    link(addressOf(next), subject ? 'button' : className, lessons.steps.more),
    !subject && branch ? link('./', 'button', t('toFirstPage')) : null,
    ...(finished && practised(step.subject) ? passOffer([step.subject]) : []),
  ].filter(Boolean);
  }
}
