---
type: decision
sources: ["[[ai-direction]]", "[[krillion-rules]]"]
updated: 2026-12-21
---
# Decision: the descent, as an earth dig
> Each answer is a stone that drops down a borehole. Every point is 20 m, so a perfect daily run (700 points) reaches 14,000 m, just past the deepest hole ever drilled. The scene copies how Krillion's descent works (depth counter, ruler, landmarks, tier lines, a falling answer, a big result) but not its ocean look ([[ai-direction]], [[original-identity]]).

## Context
The user wanted the descent "exactly like that" ([[ai-direction]]). Krillion's ocean, boat, krill and wording are its identity ([[krillion-rules]]). The user chose the earth-dig setting from three options.

## Choice
- **Scale:** `METRES_PER_POINT = 20` (`src/engine/geology.ts`). A 100-point answer drops 2,000 m.
- **Layers and landmarks:** topsoil to mantle, and real depths (Tube station, Eiffel Tower, Boulby mine, Kola borehole, the Moho). The depths are rounded *(general knowledge)*.
- **Physics** (`src/engine/physics.ts`): gravity with quadratic drag up to a terminal speed that scales with the drop; it brakes when the stopping distance reaches the target; an under-damped spring makes it bob once and rest exactly on the target. Long and short drops both take about 1–3 s (`tests/dig.test.ts`).
- **Real time at any frame rate:** the scene runs the physics in 1/120 s steps, so a slow or background tab does not slow the fall (`src/ui/DigScene.tsx`).
- **Scene** (canvas): strata with texture, fossils and pebbles, the borehole, the rig on the surface, landmark labels on the left, a ruler with a "YOU" marker on the right, dashed tier lines for the current drop, rock chips and a landing ring. Earlier answers stay in the rock where they landed.
- **HUD and cards** are HTML on top: depth (live), squares per prompt in tier colours, score, home and sound buttons, the prompt card, the answer box with a round timer, and the result ("DEEP CUT", the word, "+86 pts · 1,720 m down", its meaning, the landmark passed).
- **Sound:** synthesised (no files): a rumble while falling, a thud and a rising chime by tier. Mute is saved (`src/ui/sound.ts`).
- **Reduced motion:** the stone lands at once.

## Consequences
- The learning screens (rarer words, maps, deep dive) sit below the scene; "Learn ▾" scrolls to them.
- Changing `METRES_PER_POINT` changes the landmarks a run reaches; the 14,000 m landmark assumes 20.
