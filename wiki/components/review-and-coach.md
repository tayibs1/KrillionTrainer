---
type: component
sources: ["[[ai-direction]]"]
updated: 2026-12-21
---
# Component: AI layer, review and coach
> The parts that turn missed words into practice: the word bank and scheduler (`src/engine/bank.ts`), the stats (`src/engine/coach.ts`), the AI client and tasks (`src/ai/`), the server proxy (`tools/ai-proxy.ts`), and three screens: the maps on the reveal, Review and Coach ([[ai-direction]]).

| Part | File | Role |
|---|---|---|
| Word bank | `src/engine/bank.ts` | Cards, interference edges, comfort words, scheduling ([[interference-scheduling]]) |
| Stats | `src/engine/coach.ts` | Per pack and prompt type: average, blanks; low answers; top interference |
| Turn log | `src/engine/storage.ts` (`recordTurn`) | Every answered prompt, newest 400, also from unfinished runs |
| AI client | `src/ai/client.ts` | `aiStatus()`, `runTask()` (parse, check, one retry, cache), `parseJSON()` |
| AI tasks | `src/ai/tasks.ts` | Prompts and checks for the six tasks ([[ai-layer]]) |
| Hooks | `src/ai/useAi.ts` | `useAiStatus()`, `useAiTask()` |
| Proxy and mock | `tools/ai-proxy.ts`, `tools/ai-mock.ts` | Key stays on the server; `FREELLM_MOCK=1` for canned replies |
| Maps | `src/ui/SemanticMap.tsx` | On the reveal: cue, contrast with your word, confusables, false friends, broader, narrower; offline: nearest answers |
| Review | `src/ui/Review.tsx`, `#/review` | Multiple choice, recall, teach-back; saved-word list with an interference bar |
| Coach | `src/ui/Coach.tsx`, `#/coach` | AI status and setup, weak packs, blocking words, comfort words, AI diagnosis |

## Data flow
```mermaid
flowchart LR
  game[Game: answer] --> onTurn[App.onTurn]
  onTurn --> log[(turn log)]
  onTurn --> bank[(word bank)]
  onTurn -. AI on .-> sims[sims task] --> bank
  bank --> review[Review]
  review -->|grades, confusions| bank
  log --> coach[Coach]
  bank --> coach
  coach -. AI on .-> diag[diagnose task]
```

## Tests
`tests/bank.test.ts`, `tests/coach.test.ts`, `tests/ai.test.ts` (JSON parsing, checks, mock replies pass the checks).
