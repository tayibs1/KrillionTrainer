---
type: decision
sources: ["[[brief]]", "[[krillion-rules]]"]
updated: 2026-12-21
---
# Decision: offline word data (WordNet + wordfreq)
> Answers and meanings come from WordNet 3.0; rarity comes from wordfreq. Both run once at build time, so the app works offline, costs nothing, and scores the same way every time ([[brief]]).

## Context
The game needs, for every prompt, a large list of accepted answers, a meaning for each, and a rarity score. Krillion merges
several datasets and a familiarity database ([[krillion-rules]]).

## Options
| Option | For | Against |
|---|---|---|
| Offline WordNet + wordfreq (chosen) | Free, offline, repeatable, ~37,000 answers with meanings | WordNet gaps and odd senses |
| Same + Claude API judge | Catches answers WordNet misses | Needs a key, costs money, scores can drift |
| Hand-curated packs | Clean lists | Small; many valid answers rejected |

## Choice
Offline. Prompts are built four ways (`tools/prompts_spec.py`):
- `category`: every hyponym of a noun synset ("a fish").
- `shades`: an adjective, its "similar to" and "also see" synsets ("a word meaning happy").
- `ways`: verb troponyms two levels deep ("a way to walk"). Deeper trees drift off-topic.
- `pattern`: single-word lemmas that match a regex ("a word ending in -ology").

## Consequences
- WordNet files some senses away from where a player looks ("pester" is under "torment", not "annoy").
  `tools/expected.py` lists common answers per prompt. The build adds the closest sense of any that are missing, with
  per-word overrides (`SENSES`) and a few hand-written entries (`MANUAL`). A test checks every listed word is accepted.
- Filters in `ok_form()` (`tools/build_data.py`) remove Latin binomials ("Bufo marinus"), symbols and abbreviations
  ("Kr", "OR"), stopword senses ("in" = inch) and very short keys.
- Prompts that were too broad or too small after filtering were dropped (e.g. "a landform", "a word for a leader").
- See [[data-pipeline]] for how the build runs.
