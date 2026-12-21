---
type: decision
sources: ["[[brief]]", "[[krillion-rules]]", "[[ai-direction]]"]
updated: 2026-12-21
---
# Decision: own name and look, same mechanics
> The trainer copies Krillion's mechanics (7 prompts, 25 seconds, rarity scoring, daily/endless/archive/packs) but not its identity. It is called Long Tail, after the long tail of word frequency, and uses a paper-and-ink look with a frequency-curve motif.

## Context
The user asked for "the same structure same mechanics" ([[brief]]). Game mechanics are fine to reuse. A game's name, art,
theme and text belong to its maker ([[krillion-rules]]).

## Choice
- Name: Long Tail. Tagline: "name the word nobody else reaches for".
- Motif: the long-tail curve. Obvious words sit in the tall head on the left; rare words in the flat tail on the right.
  Each reveal plots your answer and the gem on it (`src/ui/TailCurve.tsx`).
- No ocean, no krill, no boat, no Krillion text or prompts. Prompts are our own, built from WordNet ([[data-source]]).

## Revision (2026-12-21)
> [!warning] Conflict
> The first version said "no depth metres". The user then asked for Krillion's descent "exactly like that" ([[ai-direction]]).
> The newer request wins: depth in metres is a mechanic, so it is in. The ocean setting is identity, so it stays out.
> The descent is an earth dig with its own art and wording ([[dig-theme]]). The code is the source of truth: `src/engine/geology.ts`.

## Consequences
New features must keep to this. See the constraint in `CLAUDE.md`.
