#!/data/data/com.termux/files/usr/bin/bash
# Supervisor loop for the Cloudflare Tunnel connector. Started by start.sh.
DIR="$HOME/projects/tunnel"
child=0
trap 'kill "$child" 2>/dev/null; wait "$child" 2>/dev/null; exit 0' TERM INT
while true; do
  cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:20241 run --token-file "$DIR/token" &
  child=$!
  wait "$child"
  echo "$(date '+%F %T') [run] cloudflared exited with $? — restarting in 10s"
  sleep 10 &
  wait $!
done
