---
type: decision
sources: ["[[krillion-rules]]", "[[brief]]"]
updated: 2026-12-21
---
# Decision: how an answer is scored
> Each answer scores 0–100: 55% from how rare the word is in general text ([[zipf-frequency]]) and 45% from its rank inside this prompt's list. A run of 7 prompts scores up to 700, like Krillion ([[krillion-rules]]).

## Rule
`score()` in `tools/build_data.py`:

- absolute = clamp((6 − zipf) / 5, 0, 1) × 100. Zipf 6+ gives 0; zipf 1 or less gives 100.
- within = log(rank) / log(n) × 100, where rank 1 is the most common answer in the list of n.
- score = round(0.55 × absolute + 0.45 × within).

Scores are computed once at build time and stored as `s`. The app never recomputes them.

## Why both parts
- Absolute rarity alone gives every answer in an all-common list (e.g. planets) a low score.
- Rank alone punishes a fairly rare word in a list full of obscure species. The log keeps mid-list words worth points.

## Tiers (`src/engine/tiers.ts`)
| Tier | Points |
|---|---|
| Obvious | 0–19 |
| Common | 20–39 |
| Uncommon | 40–59 |
| Rare | 60–79 |
| Deep cut | 80–94 |
| Legendary | 95–100 |

## Gem and "words worth learning"
- The gem (Krillion's featured answer has a similar role): a single lowercase word with zipf 1.5–3.2 and score 55+. It is rare
  enough to score well and real enough to use. See `pick_gem()`.
- "Words worth learning": score 55+, zipf 1.5–3.5, at most two words. See `worthLearning()`.

## Known limitation
Zipf counts word forms, not senses. A rare sense of a common word ("jack" the fish, "date" the fruit) scores as common.
Krillion's mechanical scoring has the same issue for prompts it scores from familiarity alone ([[krillion-rules]]).
