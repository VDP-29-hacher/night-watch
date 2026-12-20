# Night Watch: a dependency security night crew

Night Watch is a small team of AI agents that looks after a repository's
vulnerable and outdated npm dependencies overnight. While you sleep, it finds
risky packages, updates them one at a time, checks that tests and the
SonarQube quality gate still pass, and opens a pull request only when
everything is green. In the morning you get an honest report of what was
fixed, what failed and why.

Built with **Tirion** (Sonar's coding agent) and run on **Omega**
(Future AGI's agent framework) for the WeMakeDevs Night Shift hackathon.

## What the agents do

| Agent | Role |
| --- | --- |
| Scout | Runs `npm audit` and `npm outdated`, builds a work queue ordered by severity (critical, high, moderate, low, then outdated). |
| Fixer | Picks the smallest version that fixes each advisory, creates a branch, updates the package, commits. |
| Verifier | Runs the test suite and reads the SonarQube Cloud quality gate for the PR. Rejects and reverts anything that breaks. |
| Reporter | Writes the morning report in `runs/` from the run log. |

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

Every step is appended to `runs/<date>.jsonl` with an ISO 8601 timestamp, the
agent, the package, the step and the result. The morning report is written to
`runs/morning-report-<date>.md`.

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
```

Pull-the-plug test: start `npm run night`, close the terminal mid-job, run it
again, and check in `runs/` that no finished package is processed twice.

## Safety

- The GitHub token is fine-grained and limited to the target repository.
- Agents can only run an allowlist of commands (`npm audit`, `npm outdated`,
  `npm install <pkg>@<version>`, `npm test`, a few `git` commands).
- Secrets live in `.env`, which is git-ignored.

## Tools used

- Tirion: main coding tool for the whole project.
- Omega: agent runtime.
- SonarQube Cloud: quality gate on this repository and on every PR the agents open.
- Claude (Anthropic) helped draft the design and this README before the build.

## License

MIT, see `LICENSE`.
