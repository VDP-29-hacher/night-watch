#!/bin/bash
# Pull-the-plug test: start Night Watch, kill it with SIGKILL in the middle of a package
# (like a power cut), start it again, and show that it resumes without redoing finished work.
set -u
cd /root/night-watch
say() { printf '\n\033[1;33m=== %s  %s ===\033[0m\n' "$(date -u +%H:%M:%S)" "$*"; }
[[ -d /root/night-watch-run-2/state ]] || { echo "the clean run's state is not archived, stopping"; exit 1; }
rm -rf state
LOG=runs/$(date -u +%F).jsonl
export NIGHT_HOURS=0.25 RESCAN_MINUTES=60
say "1. Night Watch starts (15-minute window)"
node src/night.js 2>&1 | grep -v -i warning &
until grep -q '"package":"express@4.22.3","step":"apply_update"' "$LOG" 2>/dev/null; do sleep 1; done
say "2. PLUG PULLED: kill -9 in the middle of express (minimist already fixed)"
pkill -9 -f 'node src/night.js'; sleep 2
pgrep -f 'node src/night.js' >/dev/null && echo "still running?!" || echo "Night Watch is dead."
say "3. What survived on disk (state/queue.json and state/checkpoint.json)"
python3 -c "
import json
for i in json.load(open('state/queue.json'))['items']: print(f\"  {i['key']:<18} {i['status']}\")"
ls -l state/
sleep 5
say "4. Night Watch is started again with the same command"
node src/night.js 2>&1 | grep -v -i warning
say "5. Proof: each package finished exactly once, and the resume line"
grep -o '"package":"[^"]*","step":"\(finish_item\|resume_from_checkpoint\)"' "$LOG" | sort | uniq -c
