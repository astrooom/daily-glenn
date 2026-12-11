# Progress

## Work order
- [x] 0. Server check, repo created (public), spec saved, .gitignore — see DECISIONS.md
- [x] 1. Read Figma, write `docs/figma-map.md` (assets downloaded to `web/src/assets/figma/`)
- [x] 2. Scaffold repo (pipeline, web, deploy/compose)
- [x] 3. AI backend: one real call from inside the container
- [x] 4. Pipeline: fixtures → live feeds
- [x] 5. Front end against sample edition
- [x] 6. Scheduler + deploy key + GitHub Pages
- [x] 7. Verify (SPEC §10)

## Verification (SPEC §10), 2026-12-11

- [x] Server report in `DECISIONS.md`.
- [x] Pipeline tests: **26 passed** (malformed XML, duplicates, TV4 video, opinion, LLM parsing: fences, bad JSON, extra data, wrong topic, fake summarizer). Ranking cases: **7 passed** in vitest (D-007).
- [x] **Real LLM call from inside the running scheduler**: `make check-llm` → `LLM CHECK OK backend=agy model=gemini-4-neon-low calls=1`. Login: a copy of agy's file token (`~/.gemini/antigravity-cli/antigravity-oauth-token`) in the container's own state dir (D-002).
- [x] Full run from live feeds: 2026-12-11, 82 stories (12 local), schema-valid, 0 fallbacks. First uncached build: 12 LLM calls, 457 s. Clusters checked with `make inspect` (D-004).
- [x] Schedules (Compose scheduler instead of systemd timers, D-001): `make status`. Ingest ran 5× (all ok); one build ran through the scheduler and pushed with the deploy key (`c916ac3 Daily Glenn bot: Edition 2026-12-11`), which triggered the Pages deploy.
- [x] GitHub Pages live: https://astrooom.github.io/daily-glenn/ serving the 2026-12-11 edition.
- [x] Visual check: `make screenshots` (Playwright, 393×852 / 1280×720 / 1440×900, EN + SV) reviewed against the Figma frames in `design-refs/` (git-ignored). Deviations: design questions below plus 11–13.
- [x] Interaction: `make check-ui` **27/27**: mouse swipe left/right/up, short-drag snap-back, prev/next buttons, ← → Enter keys, reduced motion cross-fades (no transform animations), skip link first in tab order, settings change preview and story page, SV/EN switches UI and stories. Touch uses the same Pointer Events path; not tested on a physical phone.
- [x] Lighthouse accessibility (live site, onboarded state): reader, story, preferences, settings, how we choose, done, onboarding all **98–100** on mobile and desktop. The two remaining findings (label-in-name on edition chips/language toggle, heading order on preferences) are fixed in the commit after the run.
- [x] README covers architecture, setup, agy login and expiry, scheduler, backups/restore, deploy key, tuning.

## Design questions
(Contradictions between spec and Figma. Status: **open** until the designer answers; the default we implemented is noted.)

1. **Mobile font.** Mobile components (`275:321`, `450:860`) use **Inter** (label 12/600, body 17/1.45, button 15/600); no Figma variable defines Inter. *Implemented:* Roboto Condensed (tokens) everywhere, mobile sizes taken from the mobile frames. Open.
2. **Illustrative stock photos** on mobile story cards (`275:326/333/340`) conflict with SPEC §7.4 (feed images only, no stock). *Implemented:* the image slot shows only a feed image with credit; otherwise a typographic card.
3. **Rail nav is inconsistent** across desktop frames: `538:123` has "Todays News" + "How it works"; `538:289/352/427` drop "Today's news" and say "How we choose news". *Implemented:* SPEC order — Today's news · How we choose news · News preferences · Settings, on every page.
4. **Topic lists differ** (desktop/mobile: Technology, Business, Culture, Health, Politics, Sports, Local; onboarding: Economy, Politics, Opinion, Sport, Culture). *Implemented:* SPEC §5.3 eight topics; no Local toggle (SPEC §11.1); no Opinion.
5. **Masthead tagline**: "Gothenburg news summarized" (`538:123`) vs "Gothenburg's news summarized" (other pages). *Implemented:* "Gothenburg's news summarized".
6. **Desktop settings** show daily/weekly summary and email/SMS notifications; mobile settings show text size/line spacing/preview. *Implemented:* merged per SPEC §7.6; summary/notifications labelled "Coming soon".
7. **Mobile Settings language toggle** uses a black filled selected state (`178:1138`), unlike the `--color-selected` fill elsewhere. *Implemented:* the Control/Button selected state (fill + ink border) for consistency. Open.
8. **"How we choose" copy** says "three to five local stories" while SPEC §6 allows up to 50 stories with 30% local. *Implemented:* SPEC numbers; the copy describes the real rule. See DECISIONS §11.5.
9. **Onboarding** mentions "Clear without color: ✓ Interested × Not interested" vs "✓ Like × Not for me" on the same screen. *Implemented:* ✓ Interested / × Not for me (SPEC §2.3).
10. **Sources rail** in `538:427` lists SR P4, SR Ekot, Göteborg Direkt, Tidningen Hisingen, which are not in our feed list. *Implemented:* the list is generated from `config.yaml`.
11. **Mobile prev/next buttons** are not in the mobile Figma frames, which rely on swiping. SPEC requires a button for every gesture. *Implemented:* round prev/next buttons beside the swipe hint. Open.
12. **Keyboard hint** ("Use ← → to move, Enter or ↑ to open") under the desktop card is not in Figma. *Implemented:* tiny muted line; remove if the designer prefers. Open.
13. **Desktop masthead** wraps "THE DAILY GLENN" onto three lines in the 242px rail at the token size (48px), as in `538:123`. The tagline uses Source Serif 4 Bold because only 700/900 are self-hosted. Open.
