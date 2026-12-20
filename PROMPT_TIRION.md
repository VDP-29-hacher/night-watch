Create a new Node.js project called "night-watch": an Omega agent team that keeps a target repository's npm dependencies secure overnight.

Packages: install @future-agi/omega-core, @future-agi/omega-sdk and @future-agi/omega-memory from npm (never install anything from the @omega scope; the cookbook's "@omega/core" imports map to "@future-agi/omega-core"). Use github.com/future-agi/omega as the reference, especially examples/cookbook/39-crash-safe-workflow, 41-nightly-scheduled-agent and 46-planner-solver-verifier-team.

The chore: every night, find vulnerable or outdated npm packages in the repository at TARGET_DIR, update them one at a time, and open a pull request only when tests and the SonarQube quality gate pass. Never merge, never push to main.

Agents (agent() from omega-core, model from OMEGA_MODEL in .env):
1. Scout: calls tool scan_dependencies (runs "npm audit --json" and "npm outdated --json" in TARGET_DIR) and returns a queue ordered by severity: critical, high, moderate, low, then outdated-only. One item per package, with current version, advisory ids and the smallest fixing version.
2. Fixer: for one queue item, chooses the target version (smallest version that fixes the advisory; avoid a major bump unless no minor/patch fixes it, and say why), then calls apply_update (git checkout -b nightwatch/<pkg>-<version>, npm install <pkg>@<version>, git commit).
3. Verifier: calls run_tests (npm test) and, after the PR is opened, sonar_gate (SonarQube Cloud Web API api/qualitygates/project_status for that pull request, polling every 60 s for up to 15 min). If tests fail or the gate fails, it marks the item failed with the reason and reverts the update: it closes the pull request if one was opened, deletes the nightwatch/ branch locally and on GitHub, and checks out the base branch again. Reverting only ever touches nightwatch/ branches and pull requests created by Night Watch. The Verifier's verdict must be a real gate in code (a decision step), not advice: a rejected item is never reported as fixed.
4. Reporter: at the end of the night, reads the run log and writes runs/morning-report-<date>.md: what was fixed (with PR links), what failed and the exact reason, what was skipped, open questions for the human, and totals. Honest about failures.

Make the deterministic parts plain toolStep() steps, and use the model only for decisions (prioritising, choosing versions, writing the report), so a small local model can run all night.

Tools (tool() with inputSchema), each with a strict allowlist; no arbitrary shell:
- scan_dependencies, apply_update, run_tests, open_pr (GitHub REST API with GITHUB_TOKEN; if a PR already exists for the branch, return it instead of creating a new one), sonar_gate, log_step.
- apply_update reuses the branch if it already exists (idempotent).

Crash safety (pull-the-plug test):
- After every superstep, handle the workflow.checkpointed event and write the checkpoint to state/checkpoint.json with an atomic write (temp file then rename), as in recipe 39.
- Keep state/queue.json with each package's status: queued, in_progress, fixed, failed, skipped, plus branch and PR url, also written atomically after every change.
- On start, if a checkpoint exists, call runner.resume(...) with it; skip packages already fixed/failed/skipped.

Night loop: src/night.js runs for NIGHT_HOURS. When the queue is empty, it waits RESCAN_MINUTES, rescans, and continues with any new items. It never stops to ask the human a question: questions go in the morning report and the item is skipped. Network errors are retried with backoff instead of crashing.

Run log: log_step appends one JSON line per step to runs/<YYYY-MM-DD>.jsonl with an ISO 8601 timestamp, agent, package, step, result and duration. Also log a heartbeat line at every rescan. Set OMEGA_TRACE_FILE to .omega/trace.json.

Scripts in package.json: "night" (node src/night.js), "report" (node src/report.js), "test".

Add unit tests (node:test) for: queue ordering by severity, version choice, atomic state writes, resume skipping finished items, PR idempotency (mock GitHub). Keep the code simple and well-named so the SonarQube Cloud quality gate passes on main.

Add .gitignore (node_modules, .env, .omega, state/), keep README.md, LICENSE (MIT) and .env.example as they are, and update the README if commands change.

Plan first and show me the plan before building. Then build step by step and commit after each working piece.
