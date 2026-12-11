#!/usr/bin/env bash
# Restore a pg_dump backup into the running db container: ./deploy/restore.sh dailyglenn-YYYYmmdd-HHMM.dump
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a
FILE="${1:?usage: restore.sh <file in $DG_DATA/backups>}"
PATH_IN="$DG_DATA/backups/$(basename "$FILE")"
[[ -f "$PATH_IN" ]] || { echo "not found: $PATH_IN"; ls -1 "$DG_DATA/backups"; exit 1; }
read -rp "This replaces the current database with $FILE. Type 'restore' to continue: " ok
[[ "$ok" == "restore" ]] || exit 1
docker compose stop scheduler
docker compose exec -T db pg_restore --clean --if-exists -U glenn -d dailyglenn < "$PATH_IN"
docker compose start scheduler
echo "restored $FILE"
