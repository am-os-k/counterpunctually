// The panel of "Find the mistakes": find the bar, give the reason, repair, check. What is found so far is kept by js/drills.js.

import { choicesHere } from '../reasons.js';
import { remarksIn } from '../drills.js';
import { stopPlaying } from '../player.js';
import { el } from '../page.js';
import { words, t, faulty } from '../content.js';
import { drill, places, state, barOf, finding, act, barName, looking, passed, freeVoices, inChorale } from './open.js';
import { markBox, listed, farewell } from './parts.js';
import { canonHelp } from './pair.js';

// The panel of a drill: find the bar, give the reason, repair, check.
export function drillParts() {
  const { mistakes, found, asking, said, wrong, near, fine } = drill;
  const count = mistakes.length;
  const now = places()[state.selected].bar;
  const isHere = (m) => !m.inBars ? places()[m.bar].bar === now || (m.from !== undefined && places()[m.from].bar === now) || m.bars?.some((i) => places()[i].bar === now) : m.inBars.includes(now + 1);
  const boxOf = (m, level) => {
    const said = words.teacher[drill.id]?.[m.id];
    const box = markBox(m, level);
    if (said) box.append(el('p', 'soft', said));
    return box;
  };
  const explain = (m) => {
    if (m.inBars) return listedBox(m, isHere(m));
    const box = boxOf(m, 'mistake');
    if (count > 1 && !state.result) box.classList.toggle('here', Boolean(isHere(m)));
    return box;
  };

  const alsoTrue = drill.also.length ? el('p', 'soft', t('drillAlso', { bar: barOf(drill.askedAt), reasons: listed(drill.also.map((id) => `“${words.reasons[id]}”`)) })) : '';
  if (finding()) {
    const show = el('button', 'quiet back', t('drillShow'));
    show.onclick = act.showMistake;
    const all = drill.list && el('button', 'quiet back', t('drillShowAll'));
    if (all) all.onclick = act.giveUp;
    if (asking) {
      const ids = drill.choices ?? Object.keys(faulty.reasons).filter((id) => mistakes.some((m) => m.id === id));
      const choices = choicesHere(drill, ids).map((id) => {
        const button = el('button', said.includes(id) ? 'right' : '', (drill.list ? faulty : words).reasons[id]);
        button.disabled = wrong.includes(id) || said.includes(id);
        button.onclick = () => act.sayReason(id);
        return button;
      });
      return [el('h2', '', el('span', 'soft', barName(barOf(state.selected)) + ' '), t(said.length ? 'drillWhyMore' : 'drillWhy')),
        el('div', 'reasons', ...choices), near ? el('p', 'bad', nearText(near)) : '', drill.missed ? show : '', all || ''];
    }
    const remarks = typeof fine === 'number' ? remarksIn(drill, fine) : [];
    return [el('h2', '', count === 1 ? t('drillFindOne') : t(drill.list ? 'listedFind' : 'drillFindMore', { count, found: found.length, by: drill.lineBy })),
      fine === null ? '' : el('p', 'bad', fine === 'already' ? t('drillAlready') : t(remarks.length ? 'drillOnlyWeak' : 'drillFine', { bar: barOf(fine) })),
      ...remarks.map((m) => boxOf(m, 'weak')),
      el('p', '', t('drillFind')), drill.missed ? show : '', all || '', alsoTrue, ...found.map(explain)];
  }
  const redo = () => {
    const button = el('button', 'quiet back', t('drillRedo'));
    button.onclick = act.redo;
    return button;
  };
  if (looking()) {
    const { also } = faulty.lines[drill.id];
    return [el('h2', '', t('listedMistakes', { by: drill.lineBy })), el('p', 'soft', t('listedHelp')), ...mistakes.map(explain), also ? el('p', '', also) : '', state.solved ? redo() : ''];
  }

  if (state.view === 'draft') return [el('h2', '', t('drillWas')), state.lost ? el('p', 'soft', t('drillLost')) : '', ...found.map(explain), state.solved ? redo() : ''];
  if (passed()) {
    return [el('h2', 'good', t(drill.shown ? 'drillDoneShown' : 'drillDone')), el('p', 'soft', t(drill.lineBy || freeVoices || inChorale ? 'drillCompareBy' : 'drillCompare')), faulty.notes[drill.id] ? el('p', '', faulty.notes[drill.id]) : '', redo(), ...farewell()];
  }
  if (state.result) {
    const left = state.result.mistakes;
    return [el('h2', 'bad', left.length === 1 ? t('resultFailOne') : t('resultFail', { count: left.length })), el('p', '', t(drill.lineBy || freeVoices || inChorale ? 'drillAgainBy' : 'drillAgain')), ...left.map(explain)];
  }
  return [el('h2', '', t('drillRepair')), el('p', '', t('drillRepairHelp')), freeVoices && canonHelp() ? el('p', '', canonHelp()) : '', el('h3', '', t('drillWas')), alsoTrue, ...(drill.list ? mistakes : found).map(explain)];
}

// Why the reason you chose isn't it.
const nearText = ([key, { between, ...values }]) => t(key, { ...values, between: between && listed(between) });

// A mistake in the words of the teacher who put it there. Pressing it goes to its bar.
function listedBox(m, here) {
  const [first, last] = [m.inBars[0], m.inBars.at(-1)];
  const button = el('button', 'row' + (here ? ' here' : ''), el('span', 'where', t('bar', { bar: first === last ? first : `${first}–${last}` })), el('span', '', faulty.lines[drill.id].mistakes[m.number]));
  if (here) button.setAttribute('aria-current', 'true');
  button.onclick = () => { stopPlaying(); act.select(Math.max(0, places().findIndex((s) => s.bar === first - 1))); };
  return button;
}
