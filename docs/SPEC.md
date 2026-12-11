# Build prompt: The Daily Glenn, a calm daily news edition (web, desktop and mobile)

> **Amendment (2026-12-11, from the owner):** everything that runs on the VPS (database, pipeline jobs, scheduler, backups) runs as one **Docker Compose** project, with **Postgres** in a container instead of a SQLite file and a scheduler container instead of systemd timers. The website is still built and served by **GitHub Pages**. See `docs/DECISIONS.md` (D-001) for how each section below maps to this. The rest of the spec is unchanged.

> Paste this whole prompt into Claude Code **running on the VPS**, started in the folder where the project should live.
> Before you start, on the VPS: `gh` logged in as **astrooom** (`gh auth login`), and the **Figma MCP server** connected to Claude Code (`claude mcp add --transport http figma https://mcp.figma.com/mcp`, then authenticate with `/mcp`; if the browser sign-in can't reach the VPS, use an SSH port forward or ask Claude Code for help). Claude Code installs everything else and walks you through the one-time Antigravity (`agy`) login.

---

## 0. Role and working style

You are building a working prototype of **The Daily Glenn**, a calm, once-a-day news edition for Gothenburg readers. It is bilingual (Swedish/English), and the same codebase is responsive across phone and desktop. Each morning there is one edition: a short stack of story cards the reader swipes through at their own pace, then a "You're all caught up" screen.

**Where things run:** you are on my **VPS**. In production, the VPS runs the whole data pipeline (hourly feed fetch, daily edition build with AI, database). **GitHub** holds the public code repo and hosts the website on **GitHub Pages**. My own computer runs nothing.

### Step 0: Check the server and set up the repo before anything else

1. **Inspect the server** and report back in one short block: OS and version, CPU cores, RAM, free disk, whether systemd is available, the timezone, and which of `git`, `node`, `python3`, `gh`, `agy` and `gemini` are installed. Install what's missing (system package manager / npm / pip; ask before using `sudo`). Choose the embedding model from the RAM: `multilingual-e5-base` with ≥ 4 GB RAM, otherwise `multilingual-e5-small`. Record the choice in `docs/DECISIONS.md`.
2. Create a **public** GitHub repo `astrooom/daily-glenn` (`gh repo create astrooom/daily-glenn --public --clone`) and work inside it. If it already exists, clone it instead.
3. Save this prompt as `docs/SPEC.md`. If I've also given you `FIGMA_FOLLOWUP_PROMPTS.md`, save it as `docs/FIGMA_FOLLOWUP_PROMPTS.md`.
4. Add a `.gitignore` for Python + Node: `.env`, `*.db`, `*.db-*`, `node_modules/`, `.venv/`, `dist/`, `.gemini/`, logs, caches. **The repo is public**, so double-check that no secrets, tokens, database files, login files or personal paths are ever committed.
5. Make the initial commit and push.
6. Commit in small, meaningful steps and push at the end of each work order step below.

### Work order (keep a running checklist in `docs/PROGRESS.md`)

1. Read the Figma file (section 2) and write `docs/figma-map.md` (section 9) **before** writing UI code.
2. Scaffold the repo (section 3).
3. Set up the AI backend and prove one call works (section 3.1). Do this early, because everything else depends on it.
4. Build the data pipeline with fixture data first, then live feeds (sections 4–6).
5. Build the front end against a checked-in sample edition JSON (sections 7–8).
6. Wire the scheduled jobs on the VPS and the website deployment (section 3.3).
7. Verify (section 10).

If something in this spec contradicts the Figma file, **this spec wins for behaviour and the Figma file wins for visuals**. Log every contradiction you find in `docs/PROGRESS.md` under "Design questions" and don't silently pick a side.

---

## 1. Product summary

- **One edition per day**, published at **07:00 Europe/Stockholm**. Previous editions stay available. The menu shows the two previous days plus Today (e.g. `7 DEC · 8 DEC · TODAY`).
- Stories come **only from public RSS feeds**: title, description, publish time and link. We never scrape article pages, which keeps us clear of paywalls (DN, SvD, GP, Aftonbladet Plus, Expressen Premium).
- Related articles from different outlets are **clustered into one story**. An LLM writes a **calm headline**, a **summary** ("What happened?") and a **framing note** ("What this means for you") in both Swedish and English. Every story lists its sources, with links out.
- The reader's topic interests change the ranking (section 6). **At least one local Gothenburg story is always included.**
- Accessibility is first-class: text size, line spacing, dyslexia-friendly font, colour-blind mode and symbols alongside colour.

Tone: calm, factual, plain language (think 8 Sidor). No alarmism, no clickbait, no exclamation marks.

---

## 2. Design source (Figma)

**File:** `https://www.figma.com/design/HhLunOncHuBKVqn2hiCyQb/News`  (fileKey `HhLunOncHuBKVqn2hiCyQb`)

Use the Figma MCP tools (`get_variable_defs`, `get_design_context`, `get_screenshot`, `get_metadata`) on the node IDs below. Treat generated reference code as a *reference*. Adapt it to our components and tokens and never paste absolute-positioned output.

### 2.1 Pages and what they're for

| Figma page | Node | Use it for |
|---|---|---|
| 01. Design System | `538:2` (token board `538:89`) | Colour and type tokens and spacing rhythm. **Source of truth for tokens.** |
| 02. Components | `538:3` | Desktop primitives: Button states `538:52`, Sidebar item `538:53`, icons `538:56`–`538:74` (Prev, Next, Print, External, Sliders, Settings, Editorial), masthead illustration "Tram and gulls" `538:77`, "Paper stack" surface `538:79` |
| 03. Templates | `538:4` | Desktop shells: Bilingual reader `538:1261`, Preference grid `538:1440`, Settings form `538:1590`, Editorial and source rail `538:1765` |
| 04. Desktop Pages | `538:5` | Final desktop screens (see 2.3) |
| Mobile web version | `178:1003` | Final mobile screens, section "Local news" `178:1004`, plus **Editable components** `275:318` (the mobile master components) |
| lofi 2 | `178:204` | **Onboarding** flow, frame `178:1984`. **Not yet themed.** Use it for structure and flow only and restyle it with the tokens. |
| lofi, lofi 4, Design system (old) | `1:2`, `240:517`, `0:1` | Ignore unless asked. |

### 2.2 Tokens (from `538:89`; re-read with `get_variable_defs` so you have the live values)

```
Color/Paper    #F8F5EB   page background
Color/Sheet    #FAF7EC   card / paper panel
Color/Ink      #201E1A   primary text
Color/Border   #58554B   card outlines
Color/Rule     #C7C0B0   dividers
Color/Selected #EAE4D7   selected nav item / selected segment / info boxes
Color/Muted    #5E594E   secondary text
Color/Blue     #244761   source badge (e.g. GP)
Color/Red      #8D2A43   source badge (e.g. SVT)
Color/Purple   #7D256B   source badge (e.g. SR)
Color/Gold     #DAC385   decorative only, never text on Paper
Color/White    #FFFFFF

Type
Daily Glenn/Masthead  Source Serif 4 Black 48/46
Daily Glenn/Headline  Source Serif 4 Bold 32/33
Daily Glenn/Body      Roboto Condensed Regular 16/19
Daily Glenn/Label     Roboto Condensed Bold 14/16 (uppercase category labels)
Daily Glenn/Tiny      Roboto Condensed Bold 11/13

Rhythm   4 / 8 / 12 / 16 / 24 / 32 · 242px desktop rail · 28px inset
```

Put these in **one** file, `web/src/styles/tokens.css`, as CSS custom properties named after the Figma variables (`Color/Paper` → `--color-paper`, `Daily Glenn/Headline` → `--type-headline-*`). **No hard-coded hex values or font sizes anywhere else.** This is what makes later Figma re-syncs cheap.

Known discrepancy: the mobile frames appear to use a different sans-serif (Inter-like) from the desktop's Roboto Condensed. Use the tokens (Roboto Condensed) on both unless the Figma variables say otherwise, and log it as a design question.

### 2.3 Screens to implement

**Desktop (≥1024px): persistent left rail (242px) + "publication stage"**

| Screen | EN node | SV node |
|---|---|---|
| Edition reader (story card on a paper stack, prev/next arrows, "3 of 12 articles read" + dot progress, sources column with outlet badges + external-link icons, utility bar: Print · EN \| SV) | `538:123` | `538:206` |
| News preferences (topic grid, LESS/MORE segmented control, "Changes are saved automatically") | `538:289` | `610:314` |
| Settings | `538:352` | `610:439` |
| How we choose the news (editorial process + "Our sources" rail, Local/National) | `538:427` | `610:581` |
| Print preview state | `538:1115` | |

Rail contents (top → bottom): masthead "THE DAILY GLENN" + tram illustration + "Gothenburg news summarized" → rule → nav (Today's news, How we choose news, News preferences, Settings) → **Edition selector** pinned near the bottom (`EDITION` label + three day chips; the active chip uses `--color-selected`).

**Mobile (<1024px): page header with hamburger → left drawer**

| Screen | Node |
|---|---|
| Today's news (swipe card stack, "1 / 3" counter, dot pager) | `178:1006` |
| Full story (category label, headline, "Morning edition · 23 Nov at 07:00", What happened?, What this means for you, Source box) | `178:1026` (also `178:1083`, `178:1102`) |
| How we choose the news | `178:1045` |
| Settings / reading settings | `178:1138` |
| Your news mix | `178:1309` |
| Edition complete ("You're all caught up!") | `178:1241` |
| Left navigation drawer (backdrop + panel, Edition chips near bottom) | `178:1490` |

Mobile master components (Editable components `275:318`): Page header `453:925`, Menu trigger `275:352`, Menu panel `275:752`, Button `275:353`, Story card variants `275:326`/`275:333`/`275:340`, Story summary `275:321`, **News card shuffle** `450:860` (states `450:608`, `450:644`, `450:680`), Reading settings `275:391`, Text size slider `275:356`, Line spacing slider `275:374`, Live reading preview `275:388`, Language EN/SV `275:894`/`275:899`, Edition complete `275:978`, Topic preference rows `275:431`…`275:542`.

**Onboarding** (`178:1984`, restyle to tokens): "Make it your news", with one topic card at a time (topic name, one-line description, two **example headlines**), `Like` / `Not for me`, progress "YOUR TOPICS · 1 OF N" with segmented bar → "Your mix is ready" (summary list with ✓ Interested / × Not for me, words + symbols) → Reading settings (text size, **dyslexia-friendly font: Standard / Lexend**, live preview) → Start reading. Onboarding shows once (flag in localStorage) and can be re-run from Settings.

### 2.4 Change notes already on the Figma canvas (node `473:577`), apply them

1. Keep **16px left/right page padding** on every mobile page.
2. **Remove the "mark as read" button.** Read state is automatic (section 7.4).
3. Fix the card shuffle: **swipe right→left = card slides out, go to next; swipe left→right = previous card comes back.** It must feel smooth (see 7.3).

---

## 3. Architecture and repo

### 3.1 Stack (everything free, no paid API keys)

- **Pipeline (on the VPS):** Python 3.11+ in a venv, `feedparser` (tolerant of broken XML), `httpx`, `SQLAlchemy`, `sentence-transformers` with the multilingual e5 model chosen in step 0 (free, CPU). Remember the e5 prefix convention: embed with `"passage: " + text`.
- **Database (on the VPS):** a **SQLite** file outside the repo (e.g. `~/.local/share/daily-glenn/news.db`), WAL mode, with an articles table keyed on the **normalised link** (unique). Access goes through SQLAlchemy so it could move to Postgres later without code changes. Add a nightly backup (copy with `sqlite3 .backup`, keep 7 days).
- **LLM: my Google AI subscription, via a CLI logged in with my Google account. No API key.**
  - **Primary: the Antigravity CLI (`agy`).** Install it with Google's official installer from antigravity.google if it isn't already installed (read the installer before running it, and don't pipe unknown scripts to bash without showing me). Sign-in on a headless server: run the login command that prints a sign-in link (e.g. `agy acp --login`, but check `agy --help` for the current one), and **tell me to open the link in my browser and paste the code back**. Then confirm the login with a tiny test call.
  - **How to call it from Python:** first look for a non-interactive one-shot mode in `agy --help` (a "print"/"prompt" flag that takes input, writes the answer to stdout and exits). If there is one, use it. If not, drive **`agy acp`** (Agent Client Protocol over stdio, JSON-RPC) from Python with an ACP client library or a small hand-written client: one session per batch, send the prompt, collect the message text, end the session. Choose the model from config via whatever option the CLI exposes, using a fast/cheap Gemini model.
  - **Fallback: the Gemini CLI** (`@google/gemini-cli`, `gemini -p …`). Use it only if `agy` can't be made to work headless, and only if it works with my subscription login.
  - **The keyring trap:** on Linux, the CLI may store its login in the system keyring (Secret Service), which often isn't running on a headless server or inside a systemd job. After logging in, **test a call from inside the actual scheduled service** (section 3.3), not just from your shell. If the login isn't visible there, fix it, e.g. with a keyring daemon started for the user service, or a file-based credential option if the CLI has one. Document what you did in the README.
  - Run each call in an **empty temporary working directory** with tools/auto-approval off where the CLI allows it, so the agent can't act on files. The prompt says "respond with JSON only, do not use tools". Parse and schema-validate the result (section 5.6).
  - Wrap all of this in a `Summarizer` interface with `AgyAcpSummarizer` (or `AgyCliSummarizer`) and `GeminiCliSummarizer` implementations, selected by `llm.backend` in config. The rest of the pipeline never knows which one is used.
  - **Batch** several clusters per call (default 8, configurable) to stay well inside the subscription's usage limits. Log how many calls each build makes.
- **Output:** static JSON files, `editions/YYYY-MM-DD.json` + `editions/index.json`, committed to the repo by the VPS.
- **Front end:** React + TypeScript + Vite, plain CSS modules over `tokens.css`, no UI kit. i18n with simple `sv.json`/`en.json` message files. Preferences live in `localStorage` (no accounts in the prototype).
- **Website hosting:** **GitHub Pages**, built and deployed by a GitHub Actions workflow on every push to `main` (free for public repos). It publishes the `web` build plus the `editions/` folder.

### 3.2 Layout

```
/pipeline
  config.yaml          feeds, topics, weights, thresholds, schedule, llm backend + model, batch size
  ingest.py            fetch all feeds -> upsert articles
  build_edition.py     window -> filter -> embed -> cluster -> score -> summarise -> write JSON -> commit + push
  summarizer/          interface, agy backend, gemini-cli backend, prompt, fake backend for tests
  scoring.py           coverage + impact -> base importance
  models.py db.py
  tests/               fixtures of real (saved) RSS XML incl. a malformed one
/deploy
  systemd/             daily-glenn-ingest.{service,timer}, daily-glenn-build.{service,timer}, daily-glenn-backup.{service,timer}
  install.sh           installs/updates the units, enables linger, prints status
/web
  src/styles/tokens.css
  src/components/…     one folder per Figma component (names match Figma)
  src/i18n/sv.json en.json
  public/editions/     sample-edition.json for dev
/editions              generated output (published)
/.github/workflows     deploy-pages.yml (build web + publish on push to main)
/docs                  SPEC.md (this file), FIGMA_FOLLOWUP_PROMPTS.md, figma-map.md, PROGRESS.md, DECISIONS.md
Makefile               make ingest / make edition DATE=… / make dev / make test / make install-timers
```

### 3.3 Schedules and deployment (all on the VPS, except the website)

Use **systemd user timers** (`loginctl enable-linger` so they run without me logged in). Fall back to cron only if systemd isn't available. Write the timers in Stockholm time (`OnCalendar=… Europe/Stockholm`) so DST is handled, and set `Persistent=true` so a run missed during a reboot happens afterwards.

- **Ingest:** every hour. RSS feeds only hold the latest ~20–50 items, so a once-a-day fetch would miss stories, especially from Aftonbladet "Senaste nytt".
- **Build edition:** daily at **05:30 Europe/Stockholm**, finishing well before 07:00. It builds the edition, commits `editions/` and pushes.
- **Backup:** nightly SQLite backup.
- **Pushing from the VPS:** use a dedicated **deploy key with write access to this repo only** (create it with `ssh-keygen`, add it with `gh repo deploy-key add … --allow-write`), configured just for this repo's remote. Don't rely on my personal `gh` login for unattended pushes.
- Each push triggers `deploy-pages.yml`, which builds the site and publishes it to GitHub Pages. Enable Pages for the repo with the "GitHub Actions" source.
- Log each run (journald is fine) with a clear one-line result. `make edition DATE=…` lets me run or re-run any day by hand.
- **Front end fallback:** it shows today's edition once it's ≥ 07:00 Stockholm *and* the file exists. Otherwise it shows the newest available edition with its date clearly labelled, never an empty screen.
- Keep jobs idempotent: re-running a build for the same date overwrites that date's file. A failed build must leave the previous editions untouched.

---

## 4. Ingestion

### 4.1 Feeds (in `config.yaml`; each has `id`, `name`, `short` badge text, `badge_color` token, `scope: national|local`, `url`, `enabled`)

**National**
| id | Outlet | URL |
|---|---|---|
| svt | SVT Nyheter | `https://www.svt.se/rss.xml` |
| ab | Aftonbladet (Senaste nytt) | `https://rss.aftonbladet.se/rss2/small/pages/sections/senastenytt/` |
| ex | Expressen (Nyheter) | `https://feeds.expressen.se/nyheter/` |
| dn | Dagens Nyheter | `https://www.dn.se/rss/` |
| svd | Svenska Dagbladet | `https://www.svd.se/feed/articles.rss` |
| tv4 | TV4 Nyheterna | `https://www.tv4.se/rss` (**skip video-only entries**: no description, or link/title patterns marking video clips) |

**Local (Gothenburg / Västra Götaland)**
| id | Outlet | URL |
|---|---|---|
| svtvast | SVT Nyheter Väst | `https://www.svt.se/nyheter/lokalt/vast/rss.xml` |
| gt | Expressen GT | `https://feeds.expressen.se/gt` |
| dngbg | DN Göteborg | `https://www.dn.se/rss/gbg` |
| gp | Göteborgs-Posten | `https://www.gp.se/rss` |

Validate every URL on first run. If one is dead or empty, log it in `DECISIONS.md`, set `enabled: false`, and propose a replacement rather than failing the run. Adding feeds should be a config change only. Send a descriptive `User-Agent` and respect `ETag`/`Last-Modified` so hourly fetching is polite.

### 4.2 Per item

Store `link` (normalised: strip `utm_*`, fragments and trailing slashes; **unique key**), `feed_id`, `scope`, `title`, `description` (HTML stripped, entities decoded), `published_at` (UTC; fall back to first-seen time if missing), `first_seen_at`, and an optional `image_url` (only from `enclosure`/`media:content` in the feed). Insert with "on conflict do nothing" on `link`, so nothing is saved twice.

Exclude opinion and non-news items by URL/category patterns in config (e.g. `/ledare/`, `/debatt/`, `/kronika`, `/kolumn`, quizzes, horoscopes, "live" tickers). Log how many items each rule excludes.

---

## 5. Building an edition

### 5.1 Time window ("we wait at least 24 hours")

The design copy says stories are shown **at least 24h after first publication**, which leaves time for corrections. Implement this as config:

- `EDITION_DELAY_HOURS = 24`, `WINDOW_HOURS = 24`.
- **Candidate stories** are clusters whose *earliest* article was published in `[T − delay − window, T − delay)`, where T = edition time.
- When clustering and summarising, **also include later articles** in the same cluster (up to T), so follow-ups and corrections are reflected.

### 5.2 Clustering

Embed `title + ". " + description`. Cluster **national and local separately**, but let a local article join a national cluster when similarity is very high (record it in both). Use agglomerative clustering on cosine distance with a threshold in config (start ~0.18 for e5-base and tune on real data). Write a small `tools/inspect_clusters.py` that prints clusters for manual tuning.

### 5.3 Topics (fixed list, every story gets exactly one)

Use a single canonical list defined in config and shared with the front end:

| key | EN | SV | Covers |
|---|---|---|---|
| politics | Politics | Politik | Government, parliament, municipal decisions, elections |
| world | World | Världen | International news |
| business | Business | Ekonomi | Economy, jobs, prices, companies, markets |
| tech | Technology & Science | Teknik & vetenskap | Tech, digital, research, climate science |
| health | Health | Hälsa | Healthcare, public health, medical research |
| society | Society | Samhälle | Crime and safety, traffic, schools, housing, environment, weather, everyday life |
| culture | Culture | Kultur | Arts, literature, theatre, music, events |
| sports | Sports | Sport | Sport |

The LLM must pick one of these keys exactly. Validate it, and if it returns anything else, retry once and then map it to `society`. *Local/National is a scope, not a topic.* See the open decision in section 11 about the "Local" row in the Figma news-mix screen.

### 5.4 Base importance score, 0–5 (computed once per story, the same for every reader)

Base importance combines two signals so that neither raw volume nor LLM opinion dominates:

1. **Coverage (0–5):** number of *distinct outlets* in the cluster, scaled per scope because the local pool is smaller.
   - National: 1→1, 2→2, 3→3, 4→4, 5+→5
   - Local: 1→2, 2→3.5, 3+→5
2. **Impact (0–5):** from the LLM using a fixed rubric, anchored on *a reader living in Gothenburg/Sweden*:
   - 5 = directly changes daily life, safety, rights or money for many readers
   - 4 = significant decision/event with clear consequences
   - 3 = notable and relevant, with moderate consequences
   - 2 = of interest, with limited consequence
   - 1 = minor
   - 0 = trivia, celebrity, sensational crime without public relevance

   The rubric lowers scores for clickbait framing, speculation and pure opinion.

`base = round(W_COV * coverage + W_IMP * impact, 1)`, with `W_COV = W_IMP = 0.5` by default (in config). Store both components in the JSON so we can show and tune them.

*Why both:* coverage alone over-rewards whatever every outlet chases (often international and sensational stories), and impact alone hides the editorial consensus signal. Because all our feeds are Swedish, world news only scores high on coverage when Swedish media broadly cover it, and the impact rubric keeps the focus local.

### 5.5 Which stories get summarised

Personal boosts (section 6) can lift a story by +1.1, so export every cluster with `base > 2 − 1.1` (i.e. > 0.9), capped at the **top 80** national + **all** local candidates. The client then applies the reader's interests and the final threshold. Also always export the top local cluster, even if its score is low.

To decide which clusters pass, compute coverage first. Then send the candidates to the LLM in batches, getting impact, topic and text in the same call, and compute `base` afterwards.

### 5.6 LLM task (batched calls through the Summarizer, JSON out)

Input per cluster: a `cluster_id` plus the cluster's titles, descriptions, outlets and times. **Nothing else.** Output for a batch is a JSON array, one object per cluster:

```json
[
  {
    "cluster_id": "…",
    "topic": "politics|world|business|tech|health|society|culture|sports",
    "impact": 0,
    "sv": { "headline": "", "summary": "", "framing": "" },
    "en": { "headline": "", "summary": "", "framing": "" }
  }
]
```

Prompt rules (put the full prompt in `summarizer/prompt.py` and version it):

- Use **only** facts present in the input. RSS descriptions are short, so if the input is thin, write less. Never invent numbers, names, causes or quotes.
- **Headline:** ≤ 70 characters, neutral and specific (who/what/where). No superlatives, no questions, no exclamation marks, no "chock", "drama", "kaos".
- **Summary ("What happened?"):** 2–3 short sentences in plain language with short words. Say where it happened.
- **Framing ("What this means for you"):** 1–2 sentences giving practical consequence or context for a Gothenburg reader. If there is none, give calm context (what happens next / who decides). If only one outlet reported it, add a short neutral note that it is single-source. **Local stories often have one source**, so this note matters there.
- Write Swedish first, then English with the same content.
- Respond with the JSON array only: no prose, no markdown fences, no tool use.

Robustness:

- Strip any stray code fences, parse, and validate every object against a schema (pydantic). Retry a failed batch once, then retry its clusters one by one. As a last resort, use the top source's original title with an empty summary and mark `"fallback": true`.
- Detect CLI problems clearly (not logged in, login expired, quota reached, CLI missing or updated with changed flags) and write a clear message to the log saying what I need to do. A failed build must leave the previous editions untouched.
- **Cache** results by a hash of the cluster's article links, so re-running a build doesn't spend quota on clusters it already summarised.
- Run calls sequentially with a small pause between them (configurable). Disable or pin the CLI's auto-update during scheduled runs if it offers that, so an update can't break the morning build. Update it deliberately instead.

### 5.7 Edition JSON (the contract between pipeline and front end; write `docs/edition.schema.json` too)

```json
{
  "edition_date": "2026-12-11",
  "published_at": "2026-12-11T07:00:00+01:00",
  "generated_at": "…",
  "window": { "from": "…", "to": "…", "delay_hours": 24 },
  "pipeline_version": "0.1.0",
  "llm": { "backend": "agy", "model": "…" },
  "stories": [
    {
      "id": "stable-hash",
      "scope": "local",
      "topic": "culture",
      "base_score": 3.6,
      "score_parts": { "coverage": 3.5, "impact": 3.7 },
      "source_count": 3,
      "single_source": false,
      "first_published": "…",
      "image": { "url": "…", "credit": "Göteborgs-Posten" },
      "sv": { "headline": "…", "summary": "…", "framing": "…" },
      "en": { "headline": "…", "summary": "…", "framing": "…" },
      "sources": [ { "feed_id": "gp", "outlet": "Göteborgs-Posten", "short": "GP", "title": "…", "url": "…", "published_at": "…" } ],
      "fallback": false
    }
  ]
}
```

`editions/index.json` lists the available dates, newest first. Include a realistic `web/public/editions/sample-edition.json`, built from the Figma example stories (tram depot in Majorna, Lindholmen cycle path, school drop-off, library story time) plus a few national ones, so the UI can be built before the pipeline works.

---

## 6. Personal ranking (client-side, deterministic)

Preferences are stored locally: `interested: Set<topicKey>` (Like/MORE) and not-interested (Not for me/LESS).

```
final = base_score + (interested.has(story.topic) ? 1.1 : 0)
```

Example: a story with base 4.0 on an interesting topic gets 5.1 and ranks above an uninteresting base-5.0 story.

Selection (all numbers in a shared `ranking.config.ts`):

1. `eligible = stories where final > 2.0` (national) / `final > LOCAL_MIN_SCORE` (local, default `2.0`, and kept separate so we can lower it if local rarely appears).
2. **Fixed national/local distribution:** `LOCAL_SHARE = 0.3` (default; see open decisions). Edition size `N = min(MAX_STORIES, eligible count)` with `MAX_STORIES = 50`. Local slots `= max(1, round(N * LOCAL_SHARE))`, filled by the top local stories by `final`, and national fills the rest. If one side runs short, **don't pad with sub-threshold stories**; just publish fewer.
3. **Local guarantee:** if no local story is eligible, include the top local story anyway.
4. **Order:** by `final` descending, ties broken by `source_count`. Make sure a local story appears within the first `LOCAL_MAX_POSITION = 3` cards.
5. Changing preferences re-ranks immediately (a "Changes are saved automatically" toast/line). Past editions are ranked with the *current* preferences.

Unit-test this function with the 5.1-beats-5.0 example, the local guarantee, the distribution, and the cap.

---

## 7. Front-end behaviour

### 7.1 Responsive shells

- **≥1024px:** persistent left rail (desktop pages). Card sits on the "paper stack" surface with prev/next arrow buttons at its sides. The utility bar has Print and EN | SV.
- **<1024px:** page header (hamburger · "Daily Glenn" wordmark · date) and a left **drawer** (`178:1490`) with backdrop. It closes on backdrop tap, Esc, the close button, or after navigation. Focus is trapped while open and returns to the trigger on close.
- In both shells, the **Edition selector (two previous days + Today)** sits near the bottom of the rail/drawer. Selecting a past day loads that edition and the header shows its date.
- 16px side padding on mobile and fluid desktop layout. Figma desktop frames are 1220×570, so scale proportionally and cap the stage width rather than copying pixel positions.

### 7.2 Routes

`/` (today's edition) · `/edition/:date` · `/story/:id` (full story) · `/preferences` · `/settings` · `/how-we-choose` · `/onboarding` · `/done` (edition complete). Use hash routing (GitHub Pages has no server-side rewrites), and set Vite's `base` to the repo path.

### 7.3 Card stack and gestures

- **Swipe left** (right→left): the current card slides out to the left and the next card is revealed. **Swipe right** (left→right): the previous card slides back in. **Swipe up or tap "Read full story"**: open the full story. Swiping down on the full story (or Back) returns.
- Implement with Pointer Events (one code path for touch and mouse drag): the card follows the finger, then on release either commits (distance > 30% of width **or** velocity above threshold) or springs back. Animate `transform` only, 60fps. The stacked cards beneath are visible as in the "paper stack" and "News card shuffle" (`450:860`) components.
- Desktop: arrow buttons, **← / →** keys, **↑ or Enter** to open, **Esc** to close. Every gesture has a button equivalent.
- Progress: "3 of 12 articles read" + dots (desktop), "1 / 3" + pager (mobile).
- After the last card comes "You're all caught up!" (`178:1241`): "The next edition arrives tomorrow" · "N stories read" · `Read today's stories again`.
- Respect `prefers-reduced-motion` with cross-fades instead of slides.

### 7.4 Story content

- **Card:** category label (`TOPIC · LOCAL` when local), calm headline, summary, optional image (only if the feed provided one, with its credit; otherwise a typographic card with no stock photo), and on desktop the **Sources** column with outlet badges (coloured square + short text, e.g. `GP`, `svt`) and an external-link icon.
- **Full story:** label, headline, "Morning edition · {date} at 07:00", **What happened?** (summary), **What this means for you** (framing), **Source** box with outlets, original titles and links, "First published · {time}", and a single-source note when relevant.
- **Read state** is automatic: a card counts as read once it has been the active card for ≥ 2s, or when it is opened. It is stored per edition in localStorage, with no "mark as read" button.

### 7.5 Preferences ("Your news mix" / "Customize your news feed")

One row per topic in section 5.3 with a LESS/MORE segmented control (`MORE` = interested). The selected segment uses border + fill + text, never colour alone. Desktop uses the 3-column grid (`538:289`) and mobile uses a list (`178:1309`). Changes save automatically.

### 7.6 Settings (merge the desktop `538:352` and mobile `178:1138` content)

- **Language:** Swedish / English. This switches UI strings **and** story text, and defaults to the browser language, falling back to Swedish.
- **Text size:** Standard / Large / Extra large (slider with 3 stops) → scales a root `--font-scale` (1 / 1.15 / 1.3). All type uses `rem` × scale.
- **Line spacing:** Comfortable / Spacious.
- **Dyslexia-friendly font:** Standard / **Lexend** (as in onboarding). Swaps `--font-body` and `--font-headline`, adds a little letter spacing, and avoids italics.
- **Colour-blind mode:** swaps any red/green semantic pairs for **blue/orange**. Add tokens `--color-cb-positive` (blue, e.g. `#244761`) and `--color-cb-negative` (orange, choose one that passes WCAG AA on Paper, ~`#A04D00`). Separately, **symbols are always on**: ✓ Interested / × Not for me, selected states use borders + weight, and outlet badges always carry text.
- **Live reading preview** box that reflects the settings instantly.
- Desktop-only items in the design (daily vs weekly summary, notifications: email/SMS/notification) render and persist locally but **don't send anything** in the prototype. Label them "Coming soon" if they're not wired.
- Restore defaults / Save changes as designed (mobile auto-saves).

### 7.7 How we choose the news

Static bilingual content in i18n files, following `538:427` / `178:1045`: why we wait 24h, what we include, how AI is used (it summarises only from RSS headlines/descriptions, and every story shows its sources), the scoring in plain words, the source list grouped Local / National (generated from `config.yaml`), and a **Transparency** box stating that local news draws on fewer outlets and so carries more risk of one-sided framing. Replace the lorem ipsum in Figma with this real copy.

### 7.8 Print

The Print button opens a print stylesheet of today's edition (masthead, headline + summary + sources per story, with no navigation). Low priority.

### 7.9 Accessibility baseline

WCAG 2.2 AA: contrast (check `--color-muted` on paper, and never put Gold behind text), semantic landmarks, visible focus rings, 44×44px touch targets, `aria-live` for "story X of N", `lang` attribute switched with the language, and a full keyboard path through everything, onboarding included.

---

## 8. Onboarding

Follow the lofi-2 flow, themed with our tokens (paper, ink, serif headlines, bordered cards like the story cards):

1. "Make it your news": one card per topic from section 5.3 with its description and two example headlines (write them, bilingual). `Like` / `Not for me` buttons; swiping left moves on (same gesture engine as 7.3). Progress shows "YOUR TOPICS · n OF N" with the segmented bar.
2. "Your mix is ready": a list with ✓ / × and words, plus `Start reading` and `Review my choices`.
3. Reading settings, reachable from every onboarding step: text size, dyslexia font, preview.

Show it on first visit only. Everything is changeable later in Preferences/Settings.

---

## 9. Making future Figma changes cheap (do this from day one)

1. **`docs/figma-map.md`:** a table of every Figma node ID → code component/file → props/variants, plus the tokens mapping. Keep it updated whenever you add a component.
2. **Component names mirror Figma names** (`Website / Story card` → `StoryCard`, `Website / Menu panel` → `MenuPanel`, `Navigation / Sidebar item` → `SidebarItem`). Figma variants become props (`State=Selected` → `state="selected"`).
3. **Tokens only in `tokens.css`**, generated or updated from `get_variable_defs`. Add `tools/sync-tokens` (a script or documented agent procedure) that re-reads the token board `538:89` and rewrites `tokens.css`, preserving our added tokens (colour-blind, font-scale) in a clearly marked section.
4. Keep design copy in i18n files, not in components, so text edits in Figma map to one place.
5. If the team uses Figma Code Connect, add mappings for the main components. This is optional.

---

## 10. Definition of done / verification

- [ ] Server report from step 0 is in `docs/DECISIONS.md`.
- [ ] `pipeline/tests` pass: malformed XML parses, duplicate links are ignored, TV4 video items are skipped, opinion items are excluded, the ranking function cases from section 6 hold, and LLM output parsing handles code fences, bad JSON and wrong topics using the fake Summarizer.
- [ ] **One real LLM call succeeds from inside the scheduled build service** (not only from your shell) and returns valid JSON for a small batch. Report which backend works (`agy` or Gemini CLI) and how the login is stored.
- [ ] A full run (`make edition DATE=…`) produces a schema-valid edition from live feeds, and `inspect_clusters` output looks sane. Report how many LLM calls it used.
- [ ] Timers are installed and enabled (show `systemctl --user list-timers`). Ingest has run at least twice, and one build has run through the timer and pushed with the deploy key.
- [ ] GitHub Pages is live with the latest edition. Give me the URL.
- [ ] Visual check against Figma at 393×852 (iPhone 16) and 1280×720/1440×900, using headless Chromium (Playwright) on the VPS. Take screenshots of each screen in section 2.3 and compare them side by side with `get_screenshot` of the matching node. List deviations in PROGRESS.md.
- [ ] Swipe left/right/up works with touch and mouse; keyboard works; reduced motion works.
- [ ] All settings visibly change the reading preview and story pages; SV/EN switch covers UI and stories.
- [ ] Lighthouse accessibility ≥ 95 on mobile.
- [ ] README: architecture overview (VPS vs GitHub), setup from scratch on a new server, the `agy` login and what to do when it expires, timers (status, logs, run now, disable), backups and restore, deploy key, how to tune thresholds.

---

## 11. Open decisions (implement the default, make it configurable, and list it in `docs/DECISIONS.md`)

1. **"Local" row in the news-mix screen.** The Figma preference grid has a Local LESS/MORE toggle, but local/national is a fixed distribution here. *Default:* don't show a Local topic toggle; local share is fixed by `LOCAL_SHARE`. *Alternative:* the toggle switches `LOCAL_SHARE` between two presets (e.g. 0.2 / 0.4).
2. **Topic list mismatch across Figma pages** (desktop/mobile: Technology, Business, Culture, Health, Politics, Sports, Local; onboarding: Economy, Politics, Opinion, Sport, Culture; components: Domestic, World, Economy, Politics, Opinion, Sport, Culture). *Default:* the 8 topics in section 5.3 everywhere, with Opinion excluded as content.
3. **Local share:** default `0.3`.
4. **Threshold applies to `final` (after boost).** The alternative is to apply it to `base` only.
5. **Max 50 stories** vs the calm "three to five local stories" copy. Consider a lower cap (e.g. 15) for the calm feel; it's a config value.
6. **24h delay:** default on, to match the "Why do we wait?" copy.
7. **Images:** feed-provided images with credit, otherwise none. Publisher images are hotlinked, which is fine for a demo but should be revisited before any public launch.
8. **AI backend:** `agy` with my subscription login by default, Gemini CLI as fallback. Whether automated daily use fits my subscription's limits and terms is my call to check. If the login proves unreliable on the server, revisit (e.g. an API-key backend).
