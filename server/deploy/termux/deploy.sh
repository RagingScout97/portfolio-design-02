#!/data/data/com.termux/files/usr/bin/bash
# Pulls the latest code for the tracked branch and restarts the API.
set -e
DIR="$HOME/projects/portfolio-api"
cd "$DIR/repo"
git pull --ff-only
cd server
npm ci --omit=dev --no-fund --no-audit
for f in run.sh start.sh stop.sh status.sh deploy.sh offsite-backup.sh; do
  install -m 700 "deploy/termux/$f" "$DIR/$f"
done
"$DIR/stop.sh"
"$DIR/start.sh"
