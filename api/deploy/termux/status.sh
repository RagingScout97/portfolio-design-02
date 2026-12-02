#!/data/data/com.termux/files/usr/bin/bash
DIR="$HOME/projects/portfolio-api"
PIDF="$DIR/run.pid"
PORT="$(grep -E '^PORT=' "$DIR/.env" 2>/dev/null | cut -d= -f2)"
if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then
  echo "RUNNING (supervisor pid $(cat "$PIDF"))"
else
  echo "NOT running"
fi
printf 'health: '
curl -s -m 5 "http://127.0.0.1:${PORT:-8082}/api/health" || printf 'unreachable'
echo
echo "--- last log lines:"
tail -n 5 "$DIR/logs/api.log" 2>/dev/null
