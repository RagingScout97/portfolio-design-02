#!/data/data/com.termux/files/usr/bin/bash
# Supervisor loop: keeps the API running, restarts it if it crashes.
# Started by start.sh — do not run directly.
DIR="$HOME/projects/portfolio-api"
set -a; . "$DIR/.env"; set +a
cd "$DIR/repo/server" || exit 1

child=0
trap 'kill "$child" 2>/dev/null; wait "$child" 2>/dev/null; exit 0' TERM INT

while true; do
  node --disable-warning=ExperimentalWarning --max-old-space-size=192 src/server.ts &
  child=$!
  wait "$child"
  code=$?
  echo "$(date '+%F %T') [run] api exited with $code — restarting in 5s"
  sleep 5 &
  wait $!
done
