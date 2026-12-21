---
type: decision
sources: ["[[krillion-rules]]"]
updated: 2026-12-21
---
# Decision: how typed answers are matched
> Exact matches and plural or verb-ending variants are accepted at once. A close typo is offered as "Did you mean …?" and needs a second Enter. A wrong answer is rejected, and the player can try again until the clock ends.

## Rule (`AnswerIndex.match()` in `src/engine/match.ts`)
1. Normalise: lowercase, strip accents, keep only a–z (`normalizeKey`). "St. Bernard" = "stbernard".
2. Exact key.
3. Variants: plurals (-s, -es, -ies, -ves) and verb endings (-ed, -ing, doubled consonants). "ambled" → "amble".
4. Typo: Damerau-Levenshtein distance 1 for keys of 5–8 letters, 2 for 9+. Only one closest answer; a tie is refused.
   Keys under 5 letters must match exactly.

## Why ask before accepting a typo
Krillion autocorrects silently ([[krillion-rules]]). Silent fuzzing could turn a wrong word into a high-scoring rare one.
Asking costs one key press and keeps the score honest.

## Why allow retries
Krillion's exact retry rule was not observed ([[krillion-rules]]). For training, retrying is better: the player keeps
thinking under the clock instead of losing the prompt to one slip. Misses are listed on the reveal screen.

## Guarded by
`python key()` and `normalizeKey()` must agree. `tests/data.test.ts` checks every stored key against `normalizeKey`.
