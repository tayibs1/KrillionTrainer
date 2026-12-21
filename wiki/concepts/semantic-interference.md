---
type: concept
sources: ["[[ai-direction]]", "[[brief]]"]
updated: 2026-12-21
---
# Semantic interference
> When a common word comes to mind first, it blocks recall of a rarer word nearby in meaning. The player knows "endoscope", but "camera" arrives first and the clock runs out. This is the failure the user described: going blank, or not reaching rare enough ([[brief]], [[ai-direction]]).

## In the game
- Every answer you give where a rarer word was available is evidence of interference: the word you said blocked the words you missed ([[ai-direction]]).
- Words you mix up in review are a second kind of evidence: you picked one where the other was right.
- How strong the effect is depends on how similar the two words are. A dictionary cannot rate that well; an LLM can (`sims` task in `src/ai/tasks.ts`).

## How the app uses it
- The word bank stores each case as an edge *said word → missed word*, with a similarity from 0 to 1 (`Edge` in `src/engine/bank.ts`).
- `interference()` turns edges into a 0–1 score per word. Review order and intervals use it ([[interference-scheduling]]).
- The reveal shows a map of the words around each missed word, with a cue to reach it next time (`src/ui/SemanticMap.tsx`).

## Related
- [[zipf-frequency]]: the common blocker is usually the high-frequency word.
