# Run logs

- `2026-12-22.jsonl` and `morning-report-2026-12-22.md`: the main unattended run, from
  2026-12-22 19:00 to 2026-12-23 02:00 UTC (7 hours). 115 timestamped lines; the longest
  gap between two lines is 10 minutes (one heartbeat every 10 minutes, a rescan every 30).
  All 5 vulnerable packages of the target repository were updated; the pull requests opened
  by an earlier run (#1 to #5) were found and reused, not duplicated.
- `first-run/`: the first run of the day, 11:30 to 18:30 UTC. Same 5 fixes, PRs #1 to #5
  opened. Its log has two gaps (15:00 to 15:10 and 15:22 to 15:26) when the laptop went to
  sleep on battery; the process resumed by itself each time. It also showed a bug, fixed in
  f0406fc: after a fix the target stayed on the update branch, so later rescans scanned the
  wrong branch.
- `pull-the-plug-test/`: the disconnection test of 2026-12-23 02:04 UTC, run with
  `plug-test.sh`. Night Watch was killed with SIGKILL right after `apply_update` of express
  (minimist already fixed), then started again with the same command: the log shows
  `resume_from_checkpoint` for express (no second `apply_update`), and every package has
  exactly one `finish_item`.
