#!/data/data/com.termux/files/usr/bin/bash
DIR="$HOME/projects/portfolio-api"
PIDF="$DIR/run.pid"
if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then
  kill "$(cat "$PIDF")"
  for _ in 1 2 3 4 5 6; do kill -0 "$(cat "$PIDF")" 2>/dev/null || break; sleep 1; done
  echo "stopped"
else
  echo "not running"
fi
rm -f "$PIDF"
