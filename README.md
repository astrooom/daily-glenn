# The Daily Glenn

A calm, once-a-day news edition for Gothenburg, in Swedish and English.

**Live:** https://astrooom.github.io/daily-glenn/

Every morning at 07:00 (Stockholm) there is one finished edition: the most important local and national stories, each summarised in plain language with what it means for you, and every story links to its sources. Nothing updates during the day. The edition covers stories that first appeared at least 24 hours earlier, so corrections and context have time to land.

Full requirements: [`docs/SPEC.md`](docs/SPEC.md). Why things are the way they are: [`docs/DECISIONS.md`](docs/DECISIONS.md). Status and open design questions: [`docs/PROGRESS.md`](docs/PROGRESS.md).

## How it works

```
 VPS (Docker Compose project "daily-glenn")                     GitHub
 ┌────────────────────────────────────────────────────┐        ┌───────────────────────────┐
 │ scheduler ── hourly ──▶ ingest: 10 RSS feeds        │        │ astrooom/daily-glenn      │
 │    │                     └─▶ Postgres (db)          │        │   editions/*.json         │
 │    ├─ 05:30 ─▶ build: cluster (multilingual-e5)     │  push  │        │ Actions          │
 │    │             score → summarise (Claude/agy)      │ ─────▶ │        ▼                  │
 │    │             → editions/DATE.json (validated)   │ deploy │   GitHub Pages (React)    │
 │    └─ 03:15 ─▶ pg_dump backup (kept 7 days)         │  key   │   ranks stories in the    │
 └────────────────────────────────────────────────────┘        │   reader's browser        │
                                                                └───────────────────────────┘
```

- **Ingest** reads only public RSS fields (title, description, link, time, image). No scraping, no paywalls. Opinion, quizzes, live tickers, reader letters and video-only items are excluded (`pipeline/config.yaml`).
- **Build** groups reports of the same event across outlets, scores each story (0.5 × coverage + 0.5 × impact), and asks the LLM for a calm headline, summary and "what this means for you" in both languages. The LLM sees only the feed headlines and descriptions. If it fails, the story gets a plain fallback, and the edition is still published.
- **The site** is static. Topic preferences, reading settings and read state stay in the browser (localStorage); nothing is sent anywhere.

```
pipeline/     Python: ingest, clustering, summarizer (claude / agy / gemini / fake), build, publish, scheduler, tests
web/          React + TypeScript + Vite front end (tokens in web/src/styles/tokens.css)
editions/     Published editions (written only by the pipeline's bot commits)
deploy/       setup, agy login copy, restore
docs/         spec, decisions, progress, Figma map, edition JSON schema
tools/        sync-tokens (Figma → tokens.css)
```

## Running it

Everything runs from the `Makefile`; `make help` lists it all.

| Task | Command |
|---|---|
| Is it running? Next runs, last results | `make status` |
| Follow the logs | `make logs` |
| Fetch feeds now | `make ingest` |
| Build and publish an edition now | `make edition` (or `make edition DATE=2026-12-11`) |
| Prove the LLM works from inside the container | `make check-llm` |
| Stop / start everything | `make down` / `make up` |
| After changing `pipeline/` or `config.yaml` | `make build restart` |

Each job prints one line, `RESULT kind=… status=… duration=… …`, which is also stored in the `build_runs` table (`make psql`).

To **pause publishing** without stopping ingest, set `DG_PUSH=0` in `.env` and run `make restart`: editions are still built, but not pushed. `make down` stops everything; data volumes are kept.

### First-time setup on a new server

Needs Docker with Compose, `make`, and `agy` signed in on the host.

```sh
git clone https://github.com/astrooom/daily-glenn.git && cd daily-glenn
make setup     # writes .env (chmod 600), data dir, deploy key, GitHub host keys, copies the agy login
gh repo deploy-key add ~/.local/share/daily-glenn/deploy_key.pub --repo astrooom/daily-glenn \
   --title "daily-glenn VPS pipeline (write)" --allow-write
make build up
make check-llm
```

The data directory (`~/.local/share/daily-glenn`) holds the deploy key, the container's copy of the agy login, and backups. It is never in the repo.

### AI backends

Summaries come from AI CLIs logged in with subscriptions, never API keys. Each call runs in an empty temporary directory with tools, MCP servers, settings files and slash commands off, and nothing is ever auto-approved.

| Order | Backend | Login | Model |
|---|---|---|---|
| 1 | `claude` (Claude Code CLI, in the image) | `CLAUDE_CODE_OAUTH_TOKEN` in `.env` | `claude-haiku-5-5` |
| 2 | `agy` (host binary, mounted read-only) | copy of the host's agy login | `gemini-4-neon-low` |

If the first is out of quota or logged out, the build switches to the next one. If every backend is out, a **plain edition** is published: the outlets' own headlines and source links, no summaries. When the CLI says when its quota resets and that is within 20 hours, the scheduler rebuilds the edition then.

**Builds are light** (DECISIONS D-012): one quick pass scores every candidate story (topic and impact, about 60 stories per request), then summaries are written only for stories that can reach some reader's edition under the site's ranking rules. A typical day is about 8 requests (2 scoring, 6 writing). Claude runs with `--effort low`, so it spends no tokens on hidden reasoning.

Log in again:

```sh
claude setup-token   # Claude: prints a long-lived token; put it in .env as CLAUDE_CODE_OAUTH_TOKEN, then make up
agy                  # agy: sign in again on the host, interactively
make agy-login       #      copies the fresh token into the container's state dir and runs check-llm
```

Backends, models and batch sizes are set in `config.yaml` (`llm:`); `DG_LLM_BACKEND` / `DG_LLM_MODEL` in `.env` override the first backend. Rebuild a day with `make edition DATE=…`; cached results are reused, so this costs little.

### Backups and restore

`pg_dump` runs daily at 03:15 into `~/.local/share/daily-glenn/backups`, and dumps older than 7 days are deleted. Published editions are also in git, so they can always be rebuilt from history.

```sh
make backup                                   # now
make restore FILE=dailyglenn-20261211-0315.dump   # asks for confirmation, replaces the database
```

### The deploy key

The pipeline pushes edition commits as "Daily Glenn bot" using a dedicated ed25519 deploy key with write access **to this repository only**. Your personal GitHub login is never used. The key is mounted into the container as a Compose secret. To rotate it: delete it under *Settings → Deploy keys*, remove `~/.local/share/daily-glenn/deploy_key*`, rerun `make setup`, and add the new public key.

## Tuning

All in `pipeline/config.yaml`; then `make build restart`.

- **Clustering.** `clustering.distance_threshold` (0.12) and `no_overlap_penalty` (0.08). Check against a real day before changing them: `make inspect DATE=2026-12-11 ARGS="--threshold 0.14"` prints the clusters. Unrelated stories in one cluster means lower the threshold; the same event split across clusters means raise it.
- **Scoring.** The `scoring:` tables (coverage per outlet count, impact rubric).
- **Feeds.** Add or disable feeds under `feeds:`; check them with `docker compose run --rm pipeline python ingest.py --validate`.
- **Ranking in the browser.** `web/src/lib/ranking.config.ts` (topic boost, local share, minimum score, max stories).

## Front-end development

```sh
make dev           # http://127.0.0.1:5173/daily-glenn/ against web/public/editions/sample-edition.json
make test          # pytest + vitest
make screenshots   # phone and desktop screenshots of every screen (Playwright in Docker)
make check-ui      # swipe, keyboard, reduced motion, settings and language checks
```

Design source: Figma file `HhLunOncHuBKVqn2hiCyQb`; the node-to-component map is in [`docs/figma-map.md`](docs/figma-map.md). Colours and type live only in `web/src/styles/tokens.css`. After a Figma token change, save the `get_variable_defs` output for node `538:89` as JSON and run `node tools/sync-tokens.mjs vars.json`. It rewrites only the generated section and keeps our added tokens (accessibility modes, spacing).

## Privacy and the public repo

See [LEGAL.md](LEGAL.md) for what we take from news outlets, the outlets' robots.txt rules, how publishers can opt out, and readers' privacy.

This repository is public. Secrets (`.env` with the Claude token, deploy key, agy login, database dumps) live only on the server and are git-ignored. The site sets no cookies, uses no analytics, and loads no third-party resources; fonts are self-hosted.
