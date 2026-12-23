# Night Watch: a dependency security night crew

Night Watch is a small team of AI agents that looks after a repository's
vulnerable and outdated npm dependencies overnight. While you sleep, it finds
risky packages, updates them one at a time, opens a pull request only after
the tests pass, and keeps it open only if the SonarQube quality gate passes
too; anything else is reverted. In the morning you get an honest report of what was
fixed, what failed and why—including a "Mistakes and limits" section showing pauses, open PRs, and report mistakes.

Built with **Tirion** (Sonar's coding agent) and run on **Omega**
(Future AGI's agent framework) for the WeMakeDevs Night Shift hackathon.

## What the agents do

| Agent | Role |
| --- | --- |
| Scout | A `scan_dependencies` tool step runs `npm audit` and `npm outdated` and builds a work queue ordered by severity (critical, high, moderate, low, then outdated). The Scout agent then says which packages come first and why. |
| Fixer | The Fixer agent writes the pull request description; an `apply_update` tool step creates the `nightwatch/<pkg>-<version>` branch, installs the smallest fixing version and commits. |
| Verifier | Tool steps run the tests, open the PR, poll the SonarQube Cloud quality gate and take the verdict in code (`src/verdict.js`). A rejected update is reverted: PR closed, branch deleted locally and on GitHub. The Verifier agent explains the verdict; it cannot change it. |
| Reporter | Writes the morning report in `runs/`; the agent writes the opening paragraph, the tables come from the facts. |

The model only writes and explains. Every decision that changes the
repository is taken by a deterministic Omega `toolStep`, so a small local
model (qwen2.5:3b on Ollama) can run all night without a quota. Each package
is one run of the Omega workflow in `src/workflow.js`; `src/night.js` loops
over the queue.

Only the Fixer and Verifier change anything, and only on branches of the
target repository. Night Watch never merges, never pushes to `main` and never
touches this repository's own code.

## Crash-safe by design (pull-the-plug test)

After every step, the state of each package (queued, in progress, fixed,
failed, skipped) and the Omega workflow checkpoint are written to `state/`
with an atomic write (temp file, then rename). On restart, Night Watch loads
the last checkpoint and resumes: finished packages are skipped, and steps that
talk to GitHub are idempotent (an existing branch or PR is reused, never
duplicated).

## Run log

Every step, plus a heartbeat every 10 minutes and at every rescan, is appended to `runs/<date>.jsonl` with an ISO 8601 timestamp, the
agent, the package, the step and the result. The morning report is written to
`runs/morning-report-<date>.md`.

The logs of the hackathon runs are in [`runs/`](runs/README.md): a 7-hour
unattended run (2026-12-22 19:00 to 2026-12-23 02:00 UTC) and its morning report.

## Setup

Requirements: Node.js 22.18+, git, a GitHub account, a SonarQube Cloud
account (free for public projects), and either a local model with Ollama or a
model vendor API key.

```bash
git clone https://github.com/<you>/night-watch && cd night-watch
npm install
cp .env.example .env   # then fill it in
```

Clone the target repository next to this one and set `TARGET_REPO` and
`TARGET_DIR` in `.env`.

## Run

```bash
npm run night          # runs for NIGHT_HOURS, resumes automatically if a checkpoint exists
npm run report         # writes the morning report from the latest run log
npm run status         # prints current night status without starting a new night
```

Pull-the-plug test: start `npm run night`, close the terminal mid-job, run it
again, and check in `runs/` that no finished package is processed twice.

## Safety

- The GitHub token is fine-grained and limited to the target repository.
- Agents can only run an allowlist of commands (`npm audit`, `npm outdated`,
  `npm install <pkg>@<version>`, `npm test`, a few `git` commands).
- Secrets live in `.env`, which is git-ignored.

## Tools used

- Omega: agent runtime (workflows, agents, tools, checkpoints).
- SonarQube Cloud: quality gate on this repository and on every PR the agents open.
- Tirion (GitHub Copilot's free plan with gpt-4.1, then Nemotron 3 Ultra on OpenRouter's free tier): the main coding agent.
- Claude Code (Anthropic): AI coding assistant used when the Copilot quota blocked Tirion.
  See "Who wrote what" below.

## Who wrote what

- **Tirion** wrote the project setup (`package.json`, licence, lockfile), the
  state, log and queue modules, the allowlisted tools (`scan_dependencies`,
  `npm`, `git`, `github`, `sonar_gate`, `version_choice`), the mock GitHub and
  their first tests (commits from 290ac60 to dcc612f), and first drafts of the
  agents and the workflow (1122da2 to 8eff627).
- When the free Copilot quota kept blocking Tirion for hours, the rest was
  written with Claude Code, in the same style: the Omega
  workflows, the verdict gate, the revert, the night loop with crash resume,
  the morning report, changes to the tools and their tests (commit 89eb08c), then the
  SonarQube fixes and the return to the base branch (6cd059d, f0406fc).
- **Tirion** came back on 2026-12-23, first on Copilot (until the rate limit again), then on
  a free OpenRouter model (Nemotron 3 Ultra), with the brief in `TIRION_TASKS.md`: it wrote
  the "Mistakes and limits" section of the morning report and `npm run status`, with their
  tests (9977e4e, b3bea71), then fixed the four bugs found in review (fe46da0). When OpenRouter's free daily limit
  stopped it, Claude Code fixed the three SonarQube findings in that new code (unhandled
  promise in `src/status.js`, `Number.isNaN`, `[[` in the test script).

## License

MIT, see `LICENSE`.
