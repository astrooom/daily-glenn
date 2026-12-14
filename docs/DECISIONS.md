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

## D-002 LLM backend: `agy --print`, no ACP client
`agy` 1.5.4 has a one-shot mode (`--print`, `--output-format json`, `--json-schema`), so SPEC's preferred path applies and `agy acp` isn't needed. Each call runs in an empty temp dir with `--sandbox` and `--disable-slash-commands`, without `--dangerously-skip-permissions` (tool requests are never auto-approved), and with `AGY_CLI_DISABLE_AUTO_UPDATE=1`. The binary is bind-mounted read-only, so it can't update itself mid-run. Update deliberately on the host (`agy update`), then run `make check-llm`.
**Login inside Docker:** the login is a file. `make agy-login` copies only `antigravity-oauth-token` into `$DG_DATA/home/.gemini/antigravity-cli/`, the container's `$HOME`. Your personal `agy` history and settings are not mounted. If the copy expires, re-run `make agy-login`.
Proven 2026-12-11: `check_llm.py` in a container returned valid JSON for a two-cluster batch.

## D-003 Model: `gemini-4-neon-low`
Timed on the same 2-cluster check: neon-low 14 s OK, carbon-low 11 s OK, hydrogen-low failed (no usable output; the fallback path handled it). Neon-low is the default; change `llm.model` or set `DG_LLM_MODEL`.

## D-004 Clustering: complete linkage, 0.12, keyword penalty
e5 vectors of unrelated Swedish headlines are already ~0.8 cosine-similar. On real articles: 0.18 merged unrelated crime stories, and average linkage at 0.10 chained a 14-article cluster of TV4 teasers. Settled on **complete linkage, threshold 0.12, plus a 0.08 distance penalty when two articles share no keyword** (5-letter stems, generic news words stop-listed). Result on 2026-12-11: 82 stories, max 2 outlets per cluster, no unrelated merges seen. Local→national join: 0.07 *and* a shared keyword. Re-tune with `make inspect DATE=… ARGS="--threshold … --penalty …"`.

Also excluded at ingest: reader letters (`^insändare`) and live chats (`^chatt`).

## D-005 Outlets that share a newsroom count once
`brand` in `config.yaml` groups svt + svtvast, dn + dngbg, ex + gt, so "distinct outlets" (coverage) isn't inflated when one newsroom's national and local feeds carry the same item.

## D-006 LLM output wrapper
The model returns `{"stories": [...]}` instead of a bare array, because `--json-schema` needs an object at the top level. The parser accepts both forms, plus code fences and surrounding prose.

## D-007 Ranking tests live with the ranking code
SPEC §10 lists the §6 ranking cases under pipeline tests, but ranking runs in the browser (`web/src/lib/ranking.ts`). Its cases are tested with vitest (`make test-web`); `make test` runs both suites.

## D-008 At most 15 stories per edition; no backfill
Chosen by Olle on 2026-12-11 (SPEC §11 open decision 5). `MAX_STORIES` is 15 in `web/src/lib/ranking.config.ts`; the 30% local share and "a local story in the first 3 cards" still apply, so 15 means about 4–5 local stories. The reader doesn't loop: after the last card comes the "edition complete" page.

No backfill of days before collection started: RSS only lists recent items. AB, Expressen, GP and SvD keep about 10 hours, so 9–10 Dec would have been thin, mostly-SVT editions. The 11 Dec and 12 Dec editions are missing some outlets for the same reason; editions from 13 Dec onward cover all 10 feeds.

## D-009 "Less" does not lower a topic
Chosen by Olle on 2026-12-11. Only "More" changes ranking (+1.1). "Less" is stored and shown, but on purpose has no effect, so important stories still reach everyone regardless of topic choices. Not a bug.

## D-010 A story counts as read when you move past it
Chosen by Olle on 2026-12-11, replacing SPEC 7.4's "2 seconds as the active card". A story is marked read when you go to the next card (swipe, button or key, including the last card) or open it. Time spent on a card doesn't count. Going back doesn't unmark anything.

## D-011 DN blocked (HTTP 406): wait a day, then drop
Since about 11:15 on 2026-12-11, both DN feeds (`dn`, `dngbg`) return HTTP 406 with an empty body to our server, most likely a block triggered by a burst of manual requests while debugging. Chosen by Olle: keep DN enabled for a day. If it is still blocked on 2026-12-12, disable both DN feeds in `config.yaml`. We do not change the user agent or address to get around a block.

Update 2026-12-12: the block lifted on its own; both DN feeds load again and `dngbg` claims its articles from `dn` as intended. DN stays enabled.

robots.txt check (2026-12-11): DN, SVT, GP, Aftonbladet, Expressen, SvD and TV4 all name AI crawlers (GPTBot, ClaudeBot, Google-Extended, …) as disallowed; DN's list is the longest (~40). None of them disallows our RSS paths for other agents (TV4 only disallows `/rss/kb`; we use `/rss`). Our bot is not on any list, but the product does pass RSS headlines and descriptions to an LLM, so this stance is worth revisiting if an outlet asks.

## D-012 Light builds; Claude first, Gemini as fallback; plain editions
On 2026-12-12 to 14 the Gemini subscription (agy) ran out: first a daily limit, then "Resets in 137h" (a weekly limit). A full build wrote Swedish and English summaries for every candidate (124 on 13 Dec, 16 requests), although many of them could never reach any reader's top 15 (on 14 Dec, 33 of 116).

- **Light builds.** Pass 1 asks only for topic and impact (≈60 stories per request). The build then keeps the stories that can reach some reader's edition (`scoring.reachable`, which mirrors `web/src/lib/ranking.ts`: each story tested with its own topic marked More; at most 14 national and 5 local slots, plus `edition.reach_margin` = 2). Pass 2 writes summaries only for those (15 per request). Stories that can never be shown are left out of the edition file. `config.yaml → ranking` mirrors `ranking.config.ts`; a test keeps them equal.
- **Backends.** Claude Code CLI with Olle's Claude subscription (token from `claude setup-token` in `.env`), model `claude-haiku-5-5`, chosen to use little of the shared subscription. A one-line system prompt replaces Claude Code's default one, and tools, MCP, settings and session saving are off. agy/Gemini is the fallback.
- **Plain editions.** If every backend is out of quota or logged out, the build still publishes: feed headlines and source links, impact from pass 1 if it ran, otherwise `llm.plain_impact` (2.5). `mode` in the edition file says `light`, `full`, `partial` or `plain`. The build exits 75 and the scheduler retries when the quota resets, if that is within 20 hours.

## D-013 The World topic is removed
The AI filed a large share of stories under World (22 of 83 on 14 Dec, 25 of 124 on 13 Dec), because "international news" overlaps with every other topic. Choosing More for World then pulled in many stories at once. We also want the edition to lean more on local news.

- Seven topics remain. The prompt says to file a story from abroad by its subject (a foreign election or war is politics, a market story is business, a disaster or crime is society). `TOPIC_KEYS` in `summarizer/prompt.py` must match `config.yaml → topics`, and a test checks this.
- `PROMPT_VERSION` and `TRIAGE_VERSION` were bumped, so cached results that say World are not reused.
- Editions from before 15 Dec still contain `world`. The site shows them as "World", gives them no topic boost, and ignores a stored World preference.

## D-014 Interface feedback round (2026-12-14)
From the group's test feedback:
- Topics are changed only under News preferences. Settings no longer links back to the onboarding; Settings → Advanced settings has a "Restart onboarding" button for testing. Settings apply at once (no Save button). The notification and summary options were removed (never built).
- The onboarding uses the reader's parts (header, paper card, bars, arrows, ← → keys, the Less/More control), has a language switch, and shows three example headlines per topic.
- Reader: while you drag, the story you are heading to lies underneath. Dots (desktop) and bars (phone) jump to a story. The phone shows one bar per story instead of a sliding window, which looked stuck. "You're all caught up" is the last card, with ← and a back arrow to the last story.
- Full story: ← → (or a sideways swipe on phones, or the buttons at the bottom) close the full story and land on the previous or next card in the reader (changed 2026-12-16; it first slid straight to the next full story). On phones the image is shown only there, so story cards keep the same height.
- How we choose: the steps and "How the points work" open on demand. The subheader under the logo is "Your morning edition" everywhere.

## D-015 No "What this means for you" (2026-12-16)
The full story no longer has a "What this means for you" section, and the LLM no longer writes the framing note, which saves tokens. The single-source note stays in the Source box. `framing` is optional in the edition schema, and older editions that still contain it are fine.

## D-016 "All caught up" is the last card of the stack (2026-12-16)
"You're all caught up" is no longer a separate page with its own throw-off and back animation. It is card number stories+1 in the reader (`?card=<number of stories>`), so → onto it and ← back off it move like any other card, and the pile thins out to it. → from the last full story also lands there. Old `/done` links redirect to it. The phone counter stops at "n / n".

## D-017 One MORE switch per topic, no LESS (2026-12-16)
LESS never changed the ranking (only MORE adds +1.1), so it looked like a choice but did nothing, and once picked there was no way back to "no preference", the state you get by skipping onboarding. Each topic now has one MORE switch: on = more of this topic, off = no preference. Not choosing never pushes a topic down, so important news still reaches everyone. A "less" saved by an older version counts as off.

## Feed validation (first run, 2026-12-11)
All 10 feeds returned items: svt 100, ab 38, ex 19, dn 116, svd 42, tv4 58, svtvast 20, gt 20, dngbg 7, gp 14. None disabled. Note that ab/ex/svd/gp only keep 8–15 h of items, so hourly ingest is required.
