# Progress

## Work order
- [x] 0. Server check, repo created (public), spec saved, .gitignore — see DECISIONS.md
- [x] 1. Read Figma, write `docs/figma-map.md` (assets downloaded to `web/src/assets/figma/`)
- [ ] 2. Scaffold repo (pipeline, web, deploy/compose)
- [ ] 3. AI backend: one real call from inside the container
- [ ] 4. Pipeline: fixtures → live feeds
- [ ] 5. Front end against sample edition
- [ ] 6. Scheduler + deploy key + GitHub Pages
- [ ] 7. Verify (SPEC §10)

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
