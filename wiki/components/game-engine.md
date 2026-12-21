---
type: component
sources: ["[[krillion-rules]]", "[[brief]]", "[[ai-direction]]"]
updated: 2026-12-21
---
# Component: game engine
> Pure TypeScript in `src/engine/`, with no UI code, covered by `tests/`. It picks prompts, matches answers, assigns tiers and stores progress in the browser.

| File | Role |
|---|---|
| `daily.ts` | 7 prompts × 25 s ([[krillion-rules]]). `dailyPrompts()`: seeded by the date, one prompt per pack where possible. `packPrompts()`, `pickMixed()` for endless (avoids recent prompts). Day #1 = 2026-12-01. |
| `match.ts` | `AnswerIndex.match()`: exact → variant → typo ([[answer-matching]]) |
| `tiers.ts` | Tiers, `worthLearning()`, `groupByTier()`, `percentile()` ([[scoring]]) |
| `storage.ts` | `localStorage` key `longtail:v1`: daily runs by date, practice history, best endless, recent prompts, and a log of every answered prompt (newest 400). Works with storage disabled. |
| `data.ts` | Loads and caches `index.json` and prompt files |
| `types.ts` | `Answer`, `PromptData`, `Run`, `Turn` |
| `physics.ts` | The falling stone: drag, braking, a spring to settle ([[dig-theme]]) |
| `geology.ts` | 20 m per point, strata, landmarks, tier lines ([[dig-theme]]) |
| `bank.ts` | Word bank and interference-aware scheduling ([[interference-scheduling]]) |
| `coach.ts` | Stats for the Coach page ([[review-and-coach]]) |

## Rules worth knowing
- A daily run is saved after every prompt, so a reload cannot replay an answered prompt.
- "Same for everyone" holds for everyone with the same data build: changing `prompts_spec.py` changes future dailies.
