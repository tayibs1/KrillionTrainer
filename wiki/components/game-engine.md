---
type: component
sources: ["[[krillion-rules]]", "[[brief]]"]
updated: 2026-12-21
---
# Component: game engine
> Pure TypeScript in `src/engine/`, with no UI code, covered by `tests/engine.test.ts`. It picks prompts, matches answers, assigns tiers and stores progress in the browser.

| File | Role |
|---|---|
| `daily.ts` | 7 prompts × 25 s ([[krillion-rules]]). `dailyPrompts()`: seeded by the date, one prompt per pack where possible. `packPrompts()`, `pickMixed()` for endless (avoids recent prompts). Day #1 = 2026-12-01. |
| `match.ts` | `AnswerIndex.match()`: exact → variant → typo ([[answer-matching]]) |
| `tiers.ts` | Tiers, `worthLearning()`, `groupByTier()`, `percentile()` ([[scoring]]) |
| `storage.ts` | `localStorage` key `longtail:v1`: daily runs by date, practice history, best endless, recent prompts. Works with storage disabled. |
| `data.ts` | Loads and caches `index.json` and prompt files |
| `types.ts` | `Answer`, `PromptData`, `Run`, `Turn` |

## Rules worth knowing
- A daily run is saved after every prompt, so a reload cannot replay an answered prompt.
- "Same for everyone" holds for everyone with the same data build: changing `prompts_spec.py` changes future dailies.
