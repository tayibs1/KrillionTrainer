---
type: concept
sources: ["[[krillion-rules]]", "[[brief]]"]
updated: 2026-12-21
---
# Zipf frequency
> A log scale of how often a word appears in text: about 7 for "the", 3 for a word a keen reader knows, 0 for a word the corpus never saw. Long Tail uses it as its familiarity measure, the way Krillion uses a familiarity database ([[krillion-rules]]).

- Zipf = log10 of occurrences per billion words *(general knowledge)*. The `wordfreq` Python library gives it for English words and phrases.
- `tools/build_data.py` stores it per answer as `z`; [[scoring]] turns it into points.
- The UI shows it in words, not numbers: "everyday word" (5+) down to "almost never written" (below 1). See `familiarity()` in `src/ui/WordCard.tsx`.
- Limitation: it counts word forms, not senses. "jack" (a fish) scores as common because "jack" is common in other senses ([[scoring]]).
