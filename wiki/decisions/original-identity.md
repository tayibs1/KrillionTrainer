---
type: decision
sources: ["[[brief]]", "[[krillion-rules]]"]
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
- No ocean, no depth metres, no krill, no Krillion text or prompts. Prompts are our own, built from WordNet ([[data-source]]).

## Consequences
New features must keep to this. See the constraint in `CLAUDE.md`.
