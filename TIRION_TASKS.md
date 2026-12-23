# Tasks for Tirion: an honest morning report, and a status command

Read README.md, src/report.js, src/log.js, src/store.js and test/ first. Present a short plan
and wait for approval before changing code. Keep the existing style (CommonJS, node:test,
no new dependencies). Run `npm test` until everything passes, then commit.

## Task 1: a "Mistakes and limits" section in the morning report (src/report.js)

The best morning report admits what went wrong. Add a section "## Mistakes and limits",
built in code from the facts (never from the model), placed after "Skipped":

1. Pauses: read the run log lines and list every gap of more than 15 minutes between two
   consecutive timestamps, as "Night Watch was paused from HH:MM to HH:MM UTC (N minutes)".
   If there is none, write "No pause: a log line at least every 15 minutes."
2. Pull requests: say that the fixed pull requests are open and waiting for a human review,
   and that Night Watch never merges them.
3. Model wording: if a Verifier note of a fixed item says the PR was "accepted", "approved",
   "merged" or "reviewed", add one line per item: "The Verifier note for <name> says the PR was
   <word>; it was not: it is open, waiting for your review."
4. Failed reverts: list any failed item whose revert was incomplete (already in `it.revert`).

Export a pure function `findPauses(logLines, minutes)` and test it, and test the new section
in test/report.test.js with fixtures (a log with a 21-minute gap, a note saying "accepted").

## Task 2: `npm run status` (new src/status.js)

Print, without starting a night: the night window from state/night.json, one line per
package from state/queue.json (name, current -> target version, status, PR URL), and the
time of the last line of today's run log. Exit 0 with "No night has started yet." if there
is no state. Add the script to package.json and a test with a temporary state directory.

Update the README ("Run" section) to mention `npm run status` and the new report section.
