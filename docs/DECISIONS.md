# Decisions

Every non-obvious choice, with the reason. Newest at the bottom of each section.

## Server report (step 0, 2026-12-11)

| | |
|---|---|
| OS | Debian GNU/Linux 13 (trixie), kernel 6.12, x86-64 |
| CPU | 8 cores |
| RAM | 57 GB total (~33 GB available) |
| Free disk | 117 GB on `/` |
| systemd | yes; user linger already enabled (not used, see D-001) |
| Timezone | Etc/UTC; all schedules are written in `Europe/Stockholm` explicitly |
| Docker | Docker 29.5, Compose v5.1; user is in the `docker` group. Other, unrelated compose projects run on this host, so we publish no ports except on 127.0.0.1. |
| git / node / python3 / gh | 2.47 / 22.23 (nvm) / 3.13.5 / 2.103 (logged in as astrooom) |
| agy | 1.5.4, already signed in. Login is **file-based** (`~/.gemini/antigravity-cli/antigravity-oauth-token`), not the keyring. |
| gemini | not installed → installed `@google/gemini-cli` 0.73.0 via user npm (fallback only) |
| make, sqlite3 | not installed → installed with apt (owner approved sudo) |

## D-000 Embedding model
`intfloat/multilingual-e5-base`: the server has ≥ 4 GB RAM. Embedded with the `passage: ` prefix.

## D-001 Everything on the VPS runs in one Docker Compose project (owner request, 2026-12-11)
Supersedes parts of SPEC §3.1 and §3.3:

| Spec said | We do |
|---|---|
| SQLite file in `~/.local/share`, WAL | **Postgres 17** container (`db`), named volume, not published to the host network. Access stays through SQLAlchemy, so SQLite still works for tests. |
| Python venv on the host | `pipeline` image (python:3.13-slim + git + postgresql-client). |
| systemd user timers | `scheduler` container running **supercronic** with `TZ=Europe/Stockholm` (DST-safe). A catch-up check on start replaces `Persistent=true`: if today's build time has passed and the edition is missing, it runs now. |
| nightly `sqlite3 .backup` | nightly `pg_dump -Fc` into a backups volume, keeping 7 days. |
| journald logs | container logs (`docker compose logs scheduler`), one result line per run. |
| `make install-timers` | `make up` / `make down` / `make status` wrap `docker compose`. |

The **website stays on GitHub Pages** (owner confirmed). The VPS pushes `editions/` with a deploy key; a local-only `preview` service (127.0.0.1) serves the built site for checks.

`agy` inside the container: the host binary (`~/.local/bin/agy`, glibc ELF) and its login directory `~/.gemini/antigravity-cli` are bind-mounted. The login is a plain file, so no keyring is needed in the container. This must still be proven by a call from inside the scheduler container (SPEC §10).
