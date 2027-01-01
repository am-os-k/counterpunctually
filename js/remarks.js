// Remarks that are about the same note belong together, and for a few of them there is a small change that settles them all.

// The places of the notes that a remark is about.
const about = (m) => (m.bar === null ? [] : m.from === undefined ? [m.bar] : [m.from, m.bar]);

// The marks in their order, as [{ marks }] or, for two or more that share a note, [{ at, marks }]. The note with the most remarks goes first.
export function sameNote(marks) {
  let left = [...marks];
  const groups = [];
  for (;;) {
    const count = new Map();
    for (const m of left) for (const i of about(m)) count.set(i, (count.get(i) ?? 0) + 1);
    const [at, most] = [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0] ?? [null, 0];
    if (most < 2) break;
    groups.push({ at, marks: left.filter((m) => about(m).includes(at)) });
    left = left.filter((m) => !about(m).includes(at));
  }
  groups.push(...left.map((m) => ({ marks: [m] })));
  return groups.sort((a, b) => marks.indexOf(a.marks[0]) - marks.indexOf(b.marks[0]));
}

// One or two other notes, near the remarks of a group, with which all of them are gone: no mistake comes up and no new remark.
// Returns [{ i, n }], or null when there is no change that small. Given notes stay.
export function smallFix(ex, line, marks, { check, candidates }) {
  const key = (m) => `${m.id} ${m.bar} ${m.from}`;
  const gone = new Set(marks.map(key));
  const allowed = new Set(check(ex, line).weak.map(key).filter((k) => !gone.has(k)));
  const touched = marks.flatMap(about);
  const first = Math.max(0, Math.min(...touched) - 1), last = Math.min(line.length - 1, Math.max(...touched) + 1);
  const places = Array.from({ length: last - first + 1 }, (_, k) => first + k).filter((i) => !ex.given?.[i] && line[i]);
  const all = candidates(ex);
  const works = (changed) => {
    const { mistakes, weak } = check(ex, changed);
    return !mistakes.length && weak.every((m) => allowed.has(key(m)));
  };
  // The nearest notes are tried first.
  const others = (i) => all.filter((n) => n.name !== line[i].name).sort((a, b) => Math.abs(a.step - line[i].step) - Math.abs(b.step - line[i].step));
  const change = (changes) => changes.reduce((l, { i, n }) => l.with(i, n), line);
  for (const i of places) for (const n of others(i)) if (works(change([{ i, n }]))) return [{ i, n }];
  for (const [k, i] of places.entries()) for (const j of places.slice(k + 1)) {
    for (const n of others(i)) for (const p of others(j)) if (works(change([{ i, n }, { i: j, n: p }]))) return [{ i, n }, { i: j, n: p }];
  }
  return null;
}
