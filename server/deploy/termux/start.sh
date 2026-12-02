#!/data/data/com.termux/files/usr/bin/bash
# Starts the portfolio API in the background (idempotent).
DIR="$HOME/projects/portfolio-api"
PIDF="$DIR/run.pid"
LOG="$DIR/logs/api.log"

if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then
  echo "already running (pid $(cat "$PIDF"))"
  exit 0
fi

mkdir -p "$DIR/logs" "$DIR/data"
# Keep the log small: rotate once past 5 MB.
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 5242880 ]; then mv "$LOG" "$LOG.1"; fi

nohup "$DIR/run.sh" >> "$LOG" 2>&1 < /dev/null &
echo $! > "$PIDF"
sleep 3
"$DIR/status.sh"
