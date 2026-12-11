#!/usr/bin/env bash
# First-time setup on a new server. Safe to re-run: it never overwrites an existing .env or key.
set -euo pipefail
cd "$(dirname "$0")/.."

DATA="${DG_DATA:-$HOME/.local/share/daily-glenn}"
mkdir -p "$DATA/home/.gemini/antigravity-cli" "$DATA/backups"
chmod 700 "$DATA" "$DATA/home"

if [[ ! -f .env ]]; then
  AGY="$(command -v agy || echo "$HOME/.local/bin/agy")"
  cat > .env <<ENV
DG_UID=$(id -u)
DG_GID=$(id -g)
DG_DATA=$DATA
AGY_BIN=$AGY
POSTGRES_PASSWORD=$(python3 -c 'import secrets;print(secrets.token_urlsafe(24))')
DG_REPO_URL=git@github.com:astrooom/daily-glenn.git
DG_PUSH=1
PREVIEW_PORT=8089
DG_LLM_BACKEND=
DG_LLM_MODEL=
ENV
  chmod 600 .env
  echo "wrote .env"
fi

if [[ ! -f "$DATA/deploy_key" ]]; then
  ssh-keygen -t ed25519 -N "" -C "daily-glenn-vps-deploy" -f "$DATA/deploy_key" -q
  chmod 600 "$DATA/deploy_key"
  echo "created deploy key; add it with write access:"
  echo "  gh repo deploy-key add $DATA/deploy_key.pub --repo astrooom/daily-glenn --title 'daily-glenn VPS pipeline (write)' --allow-write"
fi

# GitHub host keys for the pipeline's pushes, from GitHub's published list (not an unverified keyscan).
mkdir -p "$DATA/home/.ssh" && chmod 700 "$DATA/home/.ssh"
if [[ ! -s "$DATA/home/.ssh/known_hosts" ]]; then
  curl -fsS https://api.github.com/meta | python3 -c 'import sys,json; [print("github.com", k) for k in json.load(sys.stdin)["ssh_keys"]]' > "$DATA/home/.ssh/known_hosts"
fi

if ! command -v agy >/dev/null; then
  echo "agy is not installed. Install it with Google's official installer (antigravity.google), sign in, then run: make agy-login"
else
  ./deploy/agy-login.sh --no-check || true
fi
echo "next: make up && make check-llm"
