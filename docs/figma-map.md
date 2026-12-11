# Figma → code map

File: `HhLunOncHuBKVqn2hiCyQb` ("News"). Re-read nodes with the Figma MCP tools; screenshots for comparison live in the git-ignored `design-refs/` folder (the design file may be private, the repo is public).

Rule: **Figma wins for visuals, SPEC wins for behaviour.** Contradictions go to `docs/PROGRESS.md → Design questions`.

## Tokens (`web/src/styles/tokens.css`)

Source: token board `538:89` via `get_variable_defs` (read 2026-12-11; values identical to SPEC §2.2). Regenerate with `tools/sync-tokens` (see that file).

| Figma variable / style | CSS custom property | Value |
|---|---|---|
| Color/Paper | `--color-paper` | #F8F5EB |
| Color/Sheet | `--color-sheet` | #FAF7EC |
| Color/Ink | `--color-ink` | #201E1A |
| Color/Border | `--color-border` | #58554B |
| Color/Rule | `--color-rule` | #C7C0B0 |
| Color/Selected | `--color-selected` | #EAE4D7 |
| Color/Muted | `--color-muted` | #5E594E |
| Color/Blue | `--color-blue` | #244761 |
| Color/Red | `--color-red` | #8D2A43 |
| Color/Purple | `--color-purple` | #7D256B |
| Color/Gold | `--color-gold` | #DAC385 (decorative only) |
| Color/White | `--color-white` | #FFFFFF |
| Daily Glenn/Masthead | `--type-masthead-{family,weight,size,line}` | Source Serif 4 900 48/46 |
| Daily Glenn/Headline | `--type-headline-*` | Source Serif 4 700 32/33 |
| Daily Glenn/Body | `--type-body-*` | Roboto Condensed 400 16/19 |
| Daily Glenn/Label | `--type-label-*` | Roboto Condensed 700 14/16, uppercase |
| Daily Glenn/Tiny | `--type-tiny-*` | Roboto Condensed 700 11/13 |
| Daily Glenn/Control (style, not on the board) | `--type-control-*` | Roboto Condensed 500 16/18 |
| radius/paper (variable used in `538:79`) | `--radius-paper` | 12px |
| radius/control (variable used in `538:52`) | `--radius-control` | 7px |
| Daily Glenn/Paper stack (effect) | `--shadow-paper` | 0 6px 13px #29241A3B |
| Rhythm | `--space-1..6` | 4/8/12/16/24/32 |
| Desktop rail / inset | `--rail-width` / `--inset` | 242px / 28px |

**Our additions** (kept in the marked section, preserved by sync): `--font-scale`, `--line-scale`, `--color-cb-positive`, `--color-cb-negative`, `--color-focus`, mobile type sizes measured from `275:321`, the Lexend font swap.

## Components

| Figma node | Figma name | Code | Props / variants |
|---|---|---|---|
| `538:52` (`538:44/46/48/50`) | Control / Button | `components/ControlButton` | `state="default"|"selected"|"disabled"` (hover is CSS) |
| `538:53` | Navigation / Sidebar item | `components/SidebarItem` | `selected`, `icon`, `label`, `to` |
| `538:56` | Icon / Prev | `components/Icon` `name="prev"` | asset `assets/figma/icon-prev.svg` |
| `538:59` | Icon / Next | `Icon name="next"` | `icon-next.svg` |
| `538:62` | Icon / Print | `Icon name="print"` | `icon-print.svg` |
| `538:65` | Icon / External | `Icon name="external"` | `icon-external.svg` |
| `538:68` | Icon / Sliders | `Icon name="sliders"` | `icon-sliders.svg` |
| `538:71` | Icon / Settings | `Icon name="settings"` | `icon-settings.svg` |
| `538:74` | Icon / Editorial | `Icon name="editorial"` | `icon-editorial.svg` |
| `538:77` | Masthead / Tram and gulls | `components/Masthead` | `assets/figma/masthead-tram-and-gulls.png` (61×66 crop of the Figma fill) |
| `538:79` | Surface / Paper stack | `components/PaperStack` | children = front sheet content; back sheets rotated −3.1° / −2.1° |
| `538:1261` | Template: Bilingual reader | `shells/DesktopShell` + `pages/EditionPage` | |
| `538:1440` | Template: Preference grid | `pages/PreferencesPage` (`layout="grid"`) | |
| `538:1590` | Template: Settings form | `pages/SettingsPage` | |
| `538:1765` | Template: Editorial and source rail | `pages/HowWeChoosePage` | |
| `453:925` | Website / Page header | `components/PageHeader` | `date`, `subtitle` |
| `275:352` | Website / Menu trigger | `components/MenuTrigger` | `expanded` |
| `275:752` | Website / Menu panel | `components/MenuPanel` | `open`, `onClose` |
| `275:353` | Website / Button | `components/ControlButton` (`variant="mobile"`) | |
| `275:326/333/340` | Website / Story card (Traffic/Schools/Weekend) | `components/StoryCard` | `story`, `lang`; image only if the feed supplied one |
| `275:321` | Website / Story summary | `components/StorySummary` | `category`, `headline`, `summary` |
| `450:860` (`450:608/644/680`) | Website / News card shuffle | `components/NewsCardShuffle` | `index`, `onNext`, `onPrev`, `onOpen` (gesture engine `hooks/useSwipe`) |
| `275:391` | Reading settings | `components/ReadingSettings` | |
| `275:356` | Text size slider | `components/StopSlider` | 3 stops |
| `275:374` | Line spacing slider | `components/StopSlider` | 2 stops |
| `275:388` | Live reading preview | `components/ReadingPreview` | |
| `275:894` / `275:899` | Language EN / SV | `components/LanguageToggle` | |
| `275:978` | Edition complete | `components/EditionComplete` | `readCount` |
| `275:431`…`275:542` | Topic preference rows | `components/TopicPreferenceRow` | `topic`, `value="less"|"more"` (`SegmentedControl`) |
| — | Edition selector (rail/drawer) | `components/EditionSelector` | `dates`, `active` |
| — | Outlet badge | `components/SourceBadge` | `short`, `color` token |

## Screens

| Screen | Desktop EN / SV | Mobile | Route |
|---|---|---|---|
| Edition reader | `538:123` / `538:206` | `178:1006` | `/`, `/edition/:date` |
| Full story | (card on desktop) | `178:1026`, `178:1083`, `178:1102` | `/story/:id` |
| News preferences | `538:289` / `610:314` | `178:1309` | `/preferences` |
| Settings | `538:352` / `610:439` | `178:1138` | `/settings` |
| How we choose | `538:427` / `610:581` | `178:1045` | `/how-we-choose` |
| Edition complete | — | `178:1241` | `/done` |
| Drawer | — | `178:1490` | (overlay) |
| Print | `538:1115` | — | print stylesheet |
| Onboarding | — | `178:1984` (lofi, restyled) | `/onboarding` |

Change notes `473:577` (16px mobile padding · no "mark as read" · swipe direction fix) are applied in code.
