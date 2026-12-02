#!/data/data/com.termux/files/usr/bin/bash
DIR="$HOME/projects/tunnel"; PIDF="$DIR/run.pid"
if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then echo "RUNNING (supervisor pid $(cat "$PIDF"))"; else echo "NOT running"; fi
printf 'ready: '; curl -s -m 5 http://127.0.0.1:20241/ready || printf 'no'; echo
echo "--- last log lines:"; tail -n 4 "$DIR/tunnel.log" 2>/dev/null
