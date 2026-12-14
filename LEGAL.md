# Sources, content use and privacy

The Daily Glenn is a small, non-commercial project: a calm, once-a-day digest of Gothenburg and Swedish news. This page describes what we take from news outlets, how we use it, and what we do (and don't do) with readers' data. It's a factual description of how the project works, not legal advice.

Last updated: 14 December 2026.

## What we take from news outlets

- **Public RSS feeds only.** We read each outlet's public RSS feed once an hour. We don't scrape web pages, go behind paywalls, log in anywhere or use any outlet's API.
- **Only the feed fields:** headline, short description, publication time, link and, where the feed includes one, an image URL with its credit. We never copy or store full articles.
- **Left out on purpose:** opinion pieces (editorials, debate, columns), reader letters, quizzes, horoscopes, live tickers and chats, and video-only items.
- **Polite fetching.** Requests identify themselves as `DailyGlennBot/0.1 (+https://github.com/astrooom/daily-glenn; calm daily news digest, RSS only)` and use conditional requests (ETag / Last-Modified), so an unchanged feed costs the outlet almost nothing.
- **Links back, always.** Every story lists its sources with links to the original articles, so readers can read the full reporting at the outlet.

## How the content is used

Reports about the same event from different outlets are grouped into one story. An AI model (Anthropic's Claude, with Google's Gemini as a backup) first scores each story's topic and importance, then writes a short, neutral headline, a summary and a "what this means for you" paragraph, in Swedish and English, for the stories that can appear in a reader's edition. The model only sees the RSS headlines and descriptions listed above; it is instructed not to add facts. If the AI fails for a story, or is unavailable that day, the story is shown with the outlet's original feed headline, a short note that no summary is available, and the source links.

How stories are scored and chosen is explained on the site, under **How we choose news**.

## Outlets' robots.txt (checked 11 December 2026)

We checked each outlet's `robots.txt`, the file where a site says which automated readers it accepts:

| Outlet | Names AI crawlers as not allowed | Disallows the RSS paths we use |
|---|---|---|
| Dagens Nyheter (DN) | Yes (about 40 crawlers) | No |
| SVT | Yes | No |
| Göteborgs-Posten | Yes | No |
| Aftonbladet | Yes | No |
| Expressen / GT | Yes | No |
| Svenska Dagbladet | Yes | No |
| TV4 | Yes | No (only `/rss/kb`, which we don't use) |

Our bot is not on any outlet's list, and none of them disallows our RSS paths for other readers. Still, every outlet signals caution about AI use of its content, and we take that seriously: **if an outlet asks us to stop using its feed, we remove it.**

**DN:** on 11 December 2026 DN's servers briefly refused our requests (HTTP 406); the block lifted on its own the next day. If an outlet blocks us for longer, we stop using its feeds. We will not try to get around a block by changing how our bot identifies itself or where it connects from.

## For publishers: opting out

If you represent one of the outlets and want your feed removed or used differently, open an issue at <https://github.com/astrooom/daily-glenn/issues> or block the user agent above. We'll disable the feed promptly, and it will no longer appear in new editions.

## Readers' privacy

- No accounts, no cookies, no analytics, no tracking and no third-party resources. Fonts are self-hosted.
- Your topic choices, reading settings and which stories you've read are stored only in your own browser (localStorage). They are never sent anywhere, and stories are ranked for you inside your browser.
- The site is static and hosted on GitHub Pages. GitHub may keep standard server logs, as for any GitHub Pages site; see [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## The code

The source code is public in this repository. Secrets (keys, logins, database dumps) live only on the project's server and are never committed.
