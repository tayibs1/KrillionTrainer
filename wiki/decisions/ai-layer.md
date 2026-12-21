---
type: decision
sources: ["[[ai-direction]]", "[[brief]]"]
updated: 2026-12-21
---
# Decision: optional AI through a local freellmapi router
> The AI layer talks to freellmapi, a router the user runs on their own machine that pools free LLM tiers behind one endpoint. A small proxy inside the Vite server adds the key, so the key never reaches the browser. The AI never scores answers; the word lists stay the referee. Every AI feature has an offline fallback.

## Context
The user asked to use freellmapi to "maximise my AI powers" ([[ai-direction]]). The project rule is that word data stays offline and free ([[data-source]], `CLAUDE.md`).

## Choice
- **Route:** browser → `/ai/chat` and `/ai/status` on the app's own server (`tools/ai-proxy.ts`) → `FREELLM_URL/v1/chat/completions` with `FREELLM_API_KEY` from `.env.local` (git-ignored). It works with `npm run dev` and `npm run preview`, not with a static `dist/` copy.
- **Model per job:** freellmapi routing names. `auto:fast` for similarity, `auto:smart` for maps, distractors and teach-back, `fusion` (several models draft, a judge merges) for the coach's diagnosis, falling back to `auto:smart`. Override with `FREELLM_MODEL_*` (`.env.example`).
- **Tasks** (`src/ai/tasks.ts`): `map`, `sims`, `distractors`, `claim`, `grade`, `diagnose`. Each has a strict `check()`; a bad reply is retried once, then the feature falls back.
- **Cache:** results in `localStorage` key `longtail:ai:v1` (newest 400), so a word is mapped once.
- **Mock:** `FREELLM_MOCK=1` answers with canned replies marked "[mock]" (`tools/ai-mock.ts`). Tests check that mock replies pass the real checks.

## What the AI does not do
- It does not accept or reject game answers, or change scores. That stays with [[answer-matching]] and [[scoring]].
- It gets no personal data: prompts, words, and the stats summary on the Coach page.

## Consequences
- Word data is still offline and free; the AI is an add-on that uses free tiers. Prompts and words do go to whichever providers the user enabled in freellmapi.
- Quality depends on the free models the router picks. The checks catch broken shapes, not wrong facts. Distractor meanings for words on the list come from WordNet, not the AI.
- Status reasons shown on the Coach page: no key, bad key, router not running, no server (static build).
