#!/data/data/com.termux/files/usr/bin/bash
DIR="$HOME/projects/tunnel"
PIDF="$DIR/run.pid"; LOG="$DIR/tunnel.log"
if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then echo "already running (pid $(cat "$PIDF"))"; exit 0; fi
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 5242880 ]; then mv "$LOG" "$LOG.1"; fi
nohup "$DIR/run.sh" >> "$LOG" 2>&1 < /dev/null &
echo $! > "$PIDF"
sleep 5
"$DIR/status.sh"
