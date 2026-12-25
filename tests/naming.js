// For the tests of the faulty lines: names what is wrong in the bar that was chosen, and then all else that is true there.
import assert from 'node:assert/strict';
import { guessReason } from '../js/drills.js';
import { trueReasons } from '../js/reasons.js';

export function nameAll(drill) {
  assert.ok(guessReason(drill, drill.asking.id));
  while (drill.asking) assert.ok(guessReason(drill, trueReasons(drill).find((id) => !drill.said.includes(id))));
}
