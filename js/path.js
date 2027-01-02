// The strip at the top of every page of a subject: its steps, and the items of the step you are in.

import { $, el, link, addressOf } from './page.js';
import { ui, byId, stepOf, isDone, isStepDone, beginOf, titleOf, t } from './content.js';

export function drawPath(open) {
  const here = open.piece ? byId(open.item) : open; // a piece of your own belongs to the page where you began it
  const step = stepOf(here);
  const subject = step.subject;
  // The steps on your way, and the one you are in.
  const steps = subject.steps.filter((s) => s.items.length || s === step).map((s, i) => {
    const done = isStepDone(s);
    // Go to the first item that isn't done yet.
    const node = link(addressOf(beginOf(s)), done ? 'done' : '',
      el('span', 'number', done ? '✓' : i + 1), el('span', 'name', s.title));
    node.title = s.about;
    if (s === step) node.setAttribute('aria-current', 'step');
    return node;
  });
  const group = step.groups.find((g) => g.items.includes(here));
  const items = group ? (group.page ? [] : group.items) : step.items.includes(here) ? step.items : step.all;
  const dots = items.length < 2 ? [] : items.map((e, i) => {
    const node = link(addressOf(e), isDone(e) ? 'done' : '', i + 1);
    node.title = titleOf(e) + (isDone(e) ? `, ${ui.done.toLowerCase()}` : '');
    node.setAttribute('aria-label', `${i + 1}: ${node.title}`);
    if (e === here) node.setAttribute('aria-current', 'page');
    return node;
  });
  $('#path').setAttribute('aria-label', t('pathLabel', { title: subject.title }));
  $('#path').replaceChildren(
    link('./#' + subject.id, 'subject', subject.title),
    el('div', 'steps', ...steps),
    group ? el('div', 'items', link(addressOf(group.page && group.page !== here ? group.page : byId(step.page)), 'group', group.title), ...dots) : dots.length ? el('div', 'items', ...dots) : '',
  );
}
