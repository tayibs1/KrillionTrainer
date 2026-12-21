---
type: overview
sources: ["[[brief]]", "[[krillion-rules]]"]
updated: 2026-12-21
---
# Overview
> Long Tail is a vocabulary trainer with Krillion's mechanics: 7 prompts a day, 25 seconds each, rarer answers score more. After every answer it shows the meaning, the rarer words you could have said, and a deep dive into every accepted answer ([[brief]], [[krillion-rules]]).

## How the parts fit
```mermaid
flowchart LR
  spec[prompts_spec.py + expected.py] --> build[build_data.py]
  wn[(WordNet 3.0)] --> build
  wf[(wordfreq)] --> build
  build --> json[public/data/*.json]
  json --> engine[src/engine]
  engine --> ui[src/ui]
  ui --> ls[(localStorage)]
```

## Pages
- Why offline data: [[data-source]]. How points work: [[scoring]], built on [[zipf-frequency]].
- How typing is judged: [[answer-matching]]. Why the name and look differ: [[original-identity]].
- Parts: [[data-pipeline]], [[game-engine]], [[ui]].

## State on 2026-12-21
241 prompts in 9 packs, about 37,000 answers. 38 tests pass. The app was played in a browser: endless, a full archive day,
a pack, the timer running out, typos, plurals, the deep dive and mobile layout.

## Open questions
- Which prompts feel unfair in real play? Players should note rejected answers; add them to `tools/expected.py`.
- Is the 55/45 score blend right? Compare scores with Krillion results for similar prompts.
