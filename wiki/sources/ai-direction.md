---
type: source
raw: "raw/ai-direction.md"
updated: 2026-12-21
---
# AI direction and the descent
> The second request: make each answer sink through a depth scene like Krillion's, and use a local freellmapi router to add AI. The user's AI note asks for interference-aware review: track which easy word blocks which rare word, and schedule review by that, not word by word.

## Key points
- The descent: depth counter, prompt squares, score, a ruler, landmarks, tier lines, the answer falling, and a big result. The user wanted it "exactly like that". The identity stays our own: an earth dig, not an ocean ([[dig-theme]], [[original-identity]]).
- AI provider: freellmapi, a self-hosted router over free LLM tiers with one OpenAI-compatible endpoint. Not installed yet ([[ai-layer]]).
- The central idea is [[semantic-interference]]: players go blank because a common word crowds out the rare one.
- Five levels: interference maps, interference-weighted scheduling, teach-back (the AI makes a mistake), near-miss distractors that get closer with mastery, and weakness tracking ([[interference-scheduling]]).

## Claims to treat with care
The note cites LECTOR results (90.2% against 88.4% for SSP-MMC, on simulated learners). These are the user's figures, not checked here. The app does not depend on them.

## Where each level lives
| Level | Built as | Page |
|---|---|---|
| 1. Interference map | `src/ui/SemanticMap.tsx`, task `map` | [[ai-layer]] |
| 2. Interference weighting | `src/engine/bank.ts`, task `sims` | [[interference-scheduling]] |
| 3. Learning by teaching | Teach-back questions in `src/ui/Review.tsx`, tasks `claim` and `grade` | [[interference-scheduling]] |
| 4. Ambiguity control | `levelFor()` in `bank.ts`, task `distractors` | [[interference-scheduling]] |
| 5. Weakness tracking | `src/engine/coach.ts`, task `diagnose` | [[ai-layer]] |
