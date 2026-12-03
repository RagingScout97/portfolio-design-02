#!/data/data/com.termux/files/usr/bin/bash
# BACKUP_HOOK: copies the nightly JSON export into a private GitHub repo and pushes.
# Arg 1: export dir (content.json + history.json). Pushes with a repo-only deploy key.
set -eu
DIR="$HOME/projects/portfolio-api"
SRC="${1:-$DIR/data/export}"
REPO="$DIR/offsite"
export GIT_SSH_COMMAND="ssh -i $DIR/offsite-key -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=accept-new"

cd "$REPO"
git pull -q --ff-only 2>/dev/null || true
cp "$SRC/content.json" "$SRC/history.json" .
git add content.json history.json
if git diff --cached --quiet; then
  echo "no changes"
  exit 0
fi
git -c user.name="portfolio-api" -c user.email="portfolio-api@localhost" \
  commit -q -m "backup $(date -u '+%F %H:%M UTC')"
git push -q origin HEAD
echo "pushed $(git rev-parse --short HEAD)"
