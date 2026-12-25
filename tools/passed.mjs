// Did every test job on GitHub pass for this commit? Run: node tools/passed.mjs <branch or commit> (it needs the gh tool)
// On work branches a run looks green even when a job in it failed, so that GitHub sends no mail: see .github/workflows/tests.yml.
// It ends with 0 when all passed, 1 when something failed, and 2 when tests are still running or haven't begun.
import { execFileSync } from 'node:child_process';

const JOBS = ['tests', 'other-browsers (firefox)', 'other-browsers (webkit)'];
const ask = (path) => JSON.parse(execFileSync('gh', ['api', `repos/am-os-k/counterpunctually/${path}`], { encoding: 'utf8' }));

const { check_runs: jobs } = ask(`commits/${process.argv[2]}/check-runs?per_page=100`);
let code = 0;
for (const name of JOBS) {
  const mine = jobs.filter((j) => j.name === name); // more than one when the commit was tested on two branches
  if (!mine.length) console.log(`${name}: not begun`);
  if (!mine.length || mine.some((j) => j.status !== 'completed')) code ||= 2;
  for (const job of mine) {
    console.log(`${name}: ${job.conclusion ?? 'running'} ${job.html_url}`);
    if (job.conclusion && job.conclusion !== 'success') code = 1;
    const notes = job.output.annotations_count ? ask(`check-runs/${job.id}/annotations`) : [];
    for (const note of notes) if (note.title === 'Unsteady test') console.log(`  unsteady: ${note.message}`);
  }
}
process.exit(code);
