#!/usr/bin/env bash
# Copy the host's agy login token into the pipeline's own agy home, then prove a call works
# from inside the scheduler container. Run after (re)signing in to agy on the host.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a

SRC="$HOME/.gemini/antigravity-cli/antigravity-oauth-token"
DST="$DG_DATA/home/.gemini/antigravity-cli"
if [[ ! -s "$SRC" ]]; then
  cat <<MSG
No agy login found at $SRC.
Sign in on this server first:
  1. run:  agy
  2. it prints a sign-in link: open it in your own browser, sign in with your Google account,
     and paste the code back into the terminal.
  3. quit agy (Ctrl-C twice) and run:  make agy-login
MSG
  exit 1
fi
mkdir -p "$DST"
install -m 600 "$SRC" "$DST/antigravity-oauth-token"
echo "copied agy login to $DST"
if [[ "${1:-}" != "--no-check" ]]; then
  docker compose exec scheduler python check_llm.py
fi
