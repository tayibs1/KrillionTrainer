---
type: overview
sources: ["[[brief]]", "[[krillion-rules]]", "[[ai-direction]]"]
updated: 2026-12-21
---
# Overview
> Long Tail is a vocabulary trainer with Krillion's mechanics: 7 prompts a day, 25 seconds each, rarer answers score more, and each answer sinks your stone deeper ([[brief]], [[krillion-rules]], [[dig-theme]]). After every answer it teaches the meaning and the rarer words you missed. Those words go into a review bank scheduled by [[semantic-interference]], with optional AI through a local freellmapi router ([[ai-direction]]).

## How the parts fit
```mermaid
flowchart LR
  spec[prompts_spec.py + expected.py] --> build[build_data.py]
  wn[(WordNet 3.0)] --> build
  wf[(wordfreq)] --> build
  build --> json[public/data/*.json]
  json --> engine[src/engine]
  engine --> ui[src/ui]
  ui --> ls[(localStorage: runs, log, word bank, AI cache)]
  ui -. optional .-> proxy[tools/ai-proxy.ts] --> router[(freellmapi on this machine)]
```

## Pages
- Why offline data: [[data-source]]. How points work: [[scoring]], built on [[zipf-frequency]].
- How typing is judged: [[answer-matching]]. Why the name and look differ: [[original-identity]].
- The descent: [[dig-theme]]. Review: [[interference-scheduling]], built on [[semantic-interference]]. AI: [[ai-layer]].
- Parts: [[data-pipeline]], [[game-engine]], [[ui]], [[review-and-coach]].

## State on 2026-12-21
241 prompts in 9 packs, about 37,000 answers. 76 tests pass. The app was played in a browser: endless, a full archive day,
a pack, the timer running out, typos, plurals, the deep dive and mobile layout. The dig scene, review (all three question
types), and the coach were checked in a browser with mock AI replies, and the no-AI fallbacks with AI off. No real LLM
has been called yet: freellmapi is not installed.

## Open questions
- Which prompts feel unfair in real play? Players should note rejected answers; add them to `tools/expected.py`.
- Is the 55/45 score blend right? Compare scores with Krillion results for similar prompts.
- How good are real free models at the six AI tasks? Check after freellmapi is set up; tune prompts in `src/ai/tasks.ts`.
- Are the interference weights right? Review a few weeks of real data on the Coach page.
