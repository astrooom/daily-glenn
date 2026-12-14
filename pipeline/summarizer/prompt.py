"""The LLM prompt (SPEC §5.6). Bump PROMPT_VERSION on any change: it is part of the cache key."""
from __future__ import annotations

import json

PROMPT_VERSION = "2026-12-15.1"

# Must match the topics in config.yaml. "world" was dropped on 2026-12-15 (DECISIONS D-013);
# older editions still contain it.
TOPIC_KEYS = ("politics", "business", "tech", "health", "society", "culture", "sports")

RUBRIC = """\
IMPACT (integer 0-5), judged for a reader living in Gothenburg / Sweden:
5 = directly changes daily life, safety, rights or money for many readers
4 = significant decision or event with clear consequences
3 = notable and relevant, with moderate consequences
2 = of interest, with limited consequence
1 = minor
0 = trivia, celebrity, sensational crime without public relevance
Score LOWER for clickbait framing, speculation and pure opinion."""

TOPICS = """\
TOPIC (exactly one key):
politics = government, parliament, municipal decisions, elections
business = economy, jobs, prices, companies, markets
tech     = tech, digital, research, climate science
health   = healthcare, public health, medical research
society  = crime and safety, traffic, schools, housing, environment, weather, everyday life
culture  = arts, literature, theatre, music, events
sports   = sport
There is no separate topic for international news: file a story from abroad by its subject
(a foreign election or war is politics, a market or trade story is business, a disaster or crime is society)."""

INSTRUCTIONS = f"""\
You write The Daily Glenn, a calm once-a-day news edition for people in Gothenburg.
Tone: calm, factual, plain language with short words and short sentences (like 8 Sidor).
No alarmism, no clickbait, no exclamation marks.

You get a JSON list of news CLUSTERS. Each cluster is one story, reported by one or more Swedish outlets
(only RSS headlines and short descriptions). For EACH cluster return one object.

RULES
- Use ONLY facts present in the input. The input is short: if it is thin, write less.
  Never invent numbers, names, causes, quotes or places.
- headline: at most 70 characters, neutral and specific (who/what/where). No superlatives, no questions,
  no exclamation marks, never words like "chock", "drama", "kaos", "shock".
- summary ("What happened?"): 2-3 short sentences in plain language. Say where it happened if the input says.
- framing ("What this means for you"): 1-2 sentences with the practical consequence or context for a
  reader in Gothenburg. If there is none, give calm context (what happens next / who decides).
  If the cluster has only ONE outlet, add a short neutral note that only one outlet has reported it
  (sv: "Uppgifterna kommer från en källa." / en: "This is based on a single source.").
- Write Swedish ("sv") first, then English ("en") with the same content.

{TOPICS}

{RUBRIC}

OUTPUT
Respond with a JSON object {{"stories": [ ... ]}} and nothing else: no prose, no markdown fences.
Do not use any tools. Each element:
{{"cluster_id": "<copied exactly>", "topic": "<topic key>", "impact": <0-5>,
  "sv": {{"headline": "", "summary": "", "framing": ""}},
  "en": {{"headline": "", "summary": "", "framing": ""}}}}
Return exactly one element per input cluster, same cluster_id values."""


TRIAGE_VERSION = "2026-12-15.1"

TRIAGE_INSTRUCTIONS = f"""\
You score news for The Daily Glenn, a calm once-a-day news edition for people in Gothenburg.

You get a JSON list of news CLUSTERS. Each cluster is one story, reported by one or more Swedish outlets
(only RSS headlines and short descriptions). For EACH cluster give only its topic and impact.
Use ONLY what the input says.

{TOPICS}

{RUBRIC}

OUTPUT
Respond with a JSON object {{"stories": [ ... ]}} and nothing else: no prose, no markdown fences.
Do not use any tools. Each element: {{"cluster_id": "<copied exactly>", "topic": "<topic key>", "impact": <0-5>}}
Return exactly one element per input cluster, same cluster_id values."""


def triage_payload(cluster: dict) -> dict:
    """Shorter than cluster_payload: headlines plus a trimmed description are enough to score."""
    return {
        "cluster_id": cluster["cluster_id"],
        "scope": cluster["scope"],
        "outlet_count": len({a["outlet"] for a in cluster["articles"]}),
        "articles": [{"title": a["title"], "description": a["description"][:240]} for a in cluster["articles"][:4]],
    }


def build_triage_prompt(clusters: list[dict]) -> str:
    payload = json.dumps([triage_payload(c) for c in clusters], ensure_ascii=False, separators=(",", ":"))
    return f"{TRIAGE_INSTRUCTIONS}\n\nCLUSTERS:\n{payload}\n"


def cluster_payload(cluster: dict) -> dict:
    """Only what the model may use: ids, titles, descriptions, outlets and times."""
    return {
        "cluster_id": cluster["cluster_id"],
        "scope": cluster["scope"],
        "outlet_count": len({a["outlet"] for a in cluster["articles"]}),
        "articles": [
            {
                "outlet": a["outlet"],
                "published_at": a["published_at"],
                "title": a["title"],
                "description": a["description"][:600],
            }
            for a in cluster["articles"][:8]
        ],
    }


def build_prompt(clusters: list[dict]) -> str:
    payload = json.dumps([cluster_payload(c) for c in clusters], ensure_ascii=False, indent=1)
    return f"{INSTRUCTIONS}\n\nCLUSTERS:\n{payload}\n"


# JSON schema handed to CLIs that support enforced structured output.
OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "stories": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "cluster_id": {"type": "string"},
                    "topic": {"type": "string", "enum": list(TOPIC_KEYS)},
                    "impact": {"type": "integer", "minimum": 0, "maximum": 5},
                    "sv": {"$ref": "#/$defs/text"},
                    "en": {"$ref": "#/$defs/text"},
                },
                "required": ["cluster_id", "topic", "impact", "sv", "en"],
            },
        }
    },
    "required": ["stories"],
    "$defs": {
        "text": {
            "type": "object",
            "properties": {"headline": {"type": "string"}, "summary": {"type": "string"}, "framing": {"type": "string"}},
            "required": ["headline", "summary", "framing"],
        }
    },
}


TRIAGE_SCHEMA = {
    "type": "object",
    "properties": {
        "stories": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "cluster_id": {"type": "string"},
                    "topic": OUTPUT_SCHEMA["properties"]["stories"]["items"]["properties"]["topic"],
                    "impact": {"type": "integer", "minimum": 0, "maximum": 5},
                },
                "required": ["cluster_id", "topic", "impact"],
            },
        }
    },
    "required": ["stories"],
}
