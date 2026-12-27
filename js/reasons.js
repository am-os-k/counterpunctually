// Spot the mistake: in one bar more than one reason can be true, and some that aren't come close.

import { interval, pretty } from './music.js';
import { tiesOf } from './rhythm.js';
import { chordAt, bassOf, withPlaces, isHeld } from './trio.js';

// The same reason has another name in each species.
const FAMILY = {
  dissonance: ['dissonance', 'strongDissonance', 'firstDissonance'],
  lowest: ['trioDissonance', 'quartetDissonance'],
  fourth: ['fourth', 'trioFourth', 'quartetFourth'],
  clash: ['trioClash', 'quartetClash'],
  notHeld: ['notHeld', 'notHeld4'],
  unprepared: ['unprepared', 'unprepared4', 'imUnprepared'],
  notReleased: ['resolution', 'resolution4', 'resolution5', 'trioResolve', 'imResolve'],
  leap: ['dissonanceLeap', 'trioPassLeap', 'trio3Leap'],
  back: ['dissonanceBack', 'trioPassBack'],
  row: ['dissonanceRow', 'trio3Row'],
  turn: ['cambiataTurn'],
  parallel: ['parallelPerfect', 'trioParallel', 'quartetParallel', 'imParallel'],
  hidden: ['hiddenPerfect', 'trioHidden', 'quartetHidden', 'quartetHiddenUpper', 'imHidden'],
  behindHeld: ['heldParallel', 'heldParallel4'],
  beats: ['parallelBeats', 'hiddenBeats', 'trioBeats'],
  end: ['ending', 'trioEnd', 'quartetEnd', 'melodyEnd', 'imEnd'],
  minorEnd: ['trioMinorEnd', 'quartetMinorEnd'],
  close: ['closeAbove', 'closeBelow', 'closeAbove2', 'closeBelow2', 'trioClose', 'quartetClose', 'melodyClose', 'melodyCloseLeap', 'imClose'],
  heldClose: ['closeHeldAbove', 'closeHeldBelow', 'trio4Close'],
  leapSize: ['tritoneLeap', 'seventhLeap', 'majorSixthLeap'],
};
const familyOf = (id) => Object.keys(FAMILY).find((name) => FAMILY[name].includes(id)) ?? id;

// The bar of the note you chose, and what sounds and moves there.
function lookAt({ ex, draft, slots, askedAt }) {
  const places = slots ?? draft.map((_, bar) => ({ bar, at: 0 }));
  const { bar } = places[askedAt];
  const here = [...places.keys()].filter((i) => places[i].bar === bar);
  const voices = Object.values(Object.groupBy([...places.keys()], (i) => places[i].voice ?? 0));
  const next = (i, by) => { const own = voices.find((v) => v.includes(i)); return own[own.indexOf(i) + by]; };
  const step = (i, by) => (!draft[i] || !draft[next(i, by)] ? 0 : draft[next(i, by)].step - draft[i].step);
  const now = ex.trio ? withPlaces(ex, places) : ex;
  const ties = slots && !ex.trio ? tiesOf(slots, draft) : [];
  const held = (i) => (ex.trio ? isHeld(now, draft, i) : Boolean(ties[i]));

  // What clashes when note i begins: "lowest", "fourth" (both with the lowest voice) or "clash" (between two others).
  function clashes(i, all = false) {
    const chord = ex.trio ? chordAt(now, draft, bar, places[i].at).filter(Boolean) : [draft[i], ex.cantus[bar]];
    const bass = ex.trio ? bassOf(chord) : ex.cantus[bar];
    return chord.flatMap((a, k) => chord.slice(k + 1).flatMap((b) => {
      const { kind, simple, quality } = interval(a, b);
      if (kind !== 'dissonant' || (!all && ![a, b].includes(draft[i]))) return [];
      if (a === bass || b === bass) return [simple === 4 && quality === 'P' ? 'fourth' : 'lowest'];
      return simple === 4 || simple === 5 ? [] : ['clash'];
    }));
  }
  return { ex, draft, places, here, voices, next, step, held, clashes };
}

// Reasons that hold for this bar although the checker names only the main one.
const ALSO = {
  dissonance: ({ onBeat }) => onBeat.length > 0,
  lowest: ({ onBeat }) => onBeat.includes('fourth') || onBeat.includes('lowest'),
  fourth: ({ onBeat }) => onBeat.includes('fourth'),
  clash: ({ onBeat }) => onBeat.includes('clash'),
  notHeld: ({ onBeat }) => onBeat.length > 0,
  // The leap of a cambiata, down a third, is the one that is allowed.
  leap: ({ ex, here, places, clashes, step }) => here.some((i) => (!ex.trio || places[i].voice === ex.moving) && clashes(i).length && (Math.abs(step(i, -1)) > 1 || Math.abs(step(i, 1)) > 1) && !(step(i, -1) === 1 && step(i, 1) === -2)),
  back: ({ here, places, clashes, step }) => here.some((i) => places[i].at && clashes(i).length && Math.abs(step(i, 1)) === 1 && step(i, -1) === step(i, 1)),
  end: ({ marks }) => marks.some((m) => FAMILY.minorEnd.includes(m.id)),
};

// Does this mistake have to do with the bar you chose?
export function touches({ slots, askedAt }, m) {
  const here = (i) => i != null && (slots ? slots[i].bar === slots[askedAt]?.bar : i === askedAt);
  return [m.bar, m.from, m.to, ...(m.bars ?? [])].some(here);
}

// All the choices that are true in the bar that was asked about.
export function trueReasons(drill) {
  const { asking, choices, marks } = drill;
  const touching = marks.filter((m) => touches(drill, m));
  const ids = new Set([asking.id, ...touching.map((m) => m.id)]);
  if (drill.ex.cantus && !drill.ex.harmony) {
    const scene = lookAt(drill);
    scene.marks = touching;
    // A dissonance on the beat, unless it is held over: then it may be there, and the question is where it goes.
    const beat = scene.here.filter((i) => !scene.places[i].at);
    scene.onBeat = beat.some(scene.held) && !CHORD.includes(familyOf(asking.id)) ? [] : beat.flatMap((i) => scene.clashes(i, true));
    for (const id of choices) if (ALSO[familyOf(id)]?.(scene)) ids.add(id);
  }
  return choices.filter((id) => ids.has(id));
}

// Some reasons can only be true in one place: the first bar, the last one, or the one before it.
const PLACES = {
  first: ['startAbove', 'startBelow', 'melodyStart', 'trioStart', 'quartetStart', 'swapStart', 'start'],
  close: [...FAMILY.close, ...FAMILY.heldClose, 'close'],
  last: [...FAMILY.end, ...FAMILY.minorEnd, 'hEnd', 'last'],
  inside: ['unisonInside'],
};
// Do you go to the last note the right way? That is as much about the last bar.
const INTO_LAST = ['melodyClose', 'melodyCloseLeap'];

// The reasons to choose from in the bar that was asked about: the ones that could be true there. "ids" are all of the drill's.
export function choicesHere(drill, ids = drill.choices) {
  const { slots, draft, askedAt, asking, said, list } = drill;
  const last = slots ? Math.max(...slots.map((s) => s.bar)) : draft.length - 1, bar = slots ? slots[askedAt].bar : askedAt;
  const at = { first: bar === 0, close: bar === last - 1, last: bar === last, inside: bar > 0 && bar < last };
  const known = new Set([...(list ? [asking.id] : trueReasons(drill)), ...said]);
  return ids.filter((id) => {
    if (known.has(id) || (bar === last && INTO_LAST.includes(id))) return true;
    if (list && id === 'ending') return bar < last; // an ending that comes too early
    const place = Object.keys(PLACES).find((name) => PLACES[name].includes(id));
    return !place || at[place];
  });
}

// A line for a reason that isn't true but comes close: by the reason you chose, and by what is really wrong.
const CHORD = ['dissonance', 'lowest', 'fourth', 'clash'];
const SWAPPED = ['swapStrong', 'swapPass', 'swapPrepare', 'swapResolve', 'swapSeventh', 'swapStart', 'swapLeap'];
const THROUGH = ['leap', 'back', 'row', 'turn'], HOLDING = ['notHeld', 'unprepared', 'notReleased'];
const NEAR = [
  [[...CHORD, ...THROUGH, ...HOLDING, 'startAbove', 'startBelow'], SWAPPED, 'nearSwapped'],
  [[...CHORD, 'notHeld'], THROUGH, 'nearMayPass'],
  [CHORD, ['unprepared', 'notReleased'], 'nearMayBeHeld'],
  [THROUGH, THROUGH, 'nearThrough'],
  [['fourth'], ['lowest'], 'nearNoFourth'],
  [['clash'], ['lowest', 'fourth'], 'nearWithLowest'],
  [['lowest', 'fourth'], ['clash'], 'nearClash'],
  [HOLDING, ['notHeld'], 'nearNotHeld'],
  [HOLDING, ['unprepared'], 'nearUnprepared'],
  [HOLDING, ['notReleased'], 'nearNotReleased'],
  [['parallel'], ['hidden'], 'nearHidden'],
  [['hidden'], ['parallel'], 'nearParallel'],
  [['parallel', 'hidden'], ['behindHeld'], 'nearBehindHeld'],
  [['behindHeld'], ['parallel', 'hidden'], 'nearNoneHeld'],
  [['parallel', 'hidden'], ['beats'], 'nearBeats'],
  [['beats'], ['parallel', 'hidden'], 'nearBarline'],
];

// Returns [the name of the text, what to fill in], or null when the reason is simply not true.
export function nearMiss(drill, id) {
  if (drill.ex.harmony) return null;
  const chosen = familyOf(id), scene = lookAt(drill);
  if (chosen === 'leapSize') return nearLeap(scene, id);
  if (chosen === 'leap' && drill.asking.id === 'cambiataTurn') return ['nearCambiata', {}];
  if (id === 'melodyCloseLeap' && drill.asking.id === 'melodyClose') return ['nearStepBelow', {}];
  const key = NEAR.find(([from, to]) => from.includes(chosen) && to.includes(familyOf(drill.asking.id)))?.[2];
  return key ? [key, {}] : null;
}

// The interval is there, but the line reaches it with another note in between, or it stands between the two voices.
function nearLeap({ ex, draft, places, here, voices }, id) {
  const isIt = (a, b) => {
    const { quality, number, semitones } = interval(a, b);
    return { tritoneLeap: semitones === 6, seventhLeap: number === 7, majorSixthLeap: quality === 'M' && number === 6 }[id];
  };
  for (const own of voices) {
    if (ex.trio && !ex.own.includes(places[own[0]].voice)) continue;
    const ways = own.map((i) => draft[i]);
    for (let from = 0; from < own.length; from++) {
      for (let to = from + 2; to < own.length && to - from <= 3; to++) {
        if (ways.slice(from, to + 1).some((n) => !n)) break; // a rest
        const up = Math.sign(ways[from + 1].step - ways[from].step);
        if (!up || !ways.slice(from, to).every((n, k) => Math.sign(ways[from + k + 1].step - n.step) === up)) break;
        if (![own[from], own[to]].some((i) => here.includes(i)) || !isIt(ways[from], ways[to])) continue;
        return [id === 'tritoneLeap' ? 'nearTritone' : 'nearLeap', { from: pretty(ways[from]), to: pretty(ways[to]), between: ways.slice(from + 1, to).map(pretty) }];
      }
    }
  }
  if (ex.cantus && !ex.trio && here.some((i) => isIt(draft[i], ex.cantus[places[i].bar]))) return ['nearVoices', {}];
  return null;
}
