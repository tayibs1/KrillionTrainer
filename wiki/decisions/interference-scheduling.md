---
type: decision
sources: ["[[ai-direction]]"]
updated: 2026-12-21
---
# Decision: review scheduled by interference, not word by word
> Rare words you missed go into a word bank. Spaced repetition decides when each one comes back, and [[semantic-interference]] changes the order and the intervals: crowded-out words come first and return sooner, and words you confuse are tested side by side. Question types follow mastery.

## Context
The user asked for LECTOR-style scheduling: use LLM similarity between words to adjust review, push the missed rare words (not the common one) into review, and space or contrast words that get confused ([[ai-direction]]).

## Options
| Option | Verdict |
|---|---|
| Plain SM-2 per word | Ignores the user's main point: words are confused in pairs |
| FSRS with fitted parameters | Needs much more review data than one player has |
| SM-2 plus an interference term (chosen) | Small, testable, and works with or without AI |

## Choice (`src/engine/bank.ts`)
- **What enters the bank:** after each prompt, `targetsFor()` picks the gem and up to two learnable words that beat your score. Your own answer never enters.
- **Edges:** if you said a word, each target gets an edge *said → target* with `misses + 1`. Default similarity 0.5 (same prompt). With AI on, the `sims` task replaces it (`App.tsx`, `onTurn`).
- **Interference** of a word: the largest `sim × min(1, 0.4 + log2(1 + misses + 2 × confusions) / 3)` over its edges.
- **Order:** `priority()` = 1 + overdue (capped at 3) + 1.5 × interference.
- **Intervals:** SM-2 style (`grade()`), then × (1 − 0.35 × interference). Forgotten words come back after 10 minutes.
- **Confusions:** a wrong pick in review calls `recordConfusion()` (similarity at least 0.7). Next session, `buildSession()` asks the pair as one contrast question.
- **Spacing:** `spread()` keeps words with similarity ≥ 0.6 at least two questions apart, unless they form a contrast question.
- **Question type by mastery:** new word → multiple choice with clearly different distractors (level 1). Seen once or twice → free recall. Every third question → teach-back. Well known (3+ reviews) → near-miss multiple choice (level 3). `levelFor()` sets the level.

## AI parts, with fallbacks
| Step | With AI | Without AI |
|---|---|---|
| Similarity | `sims` task, fast model | 0.5 per shared prompt; 0.7 after a confusion |
| Distractors | `distractors` task at the level; words the word list knows keep their dictionary meaning | Answers to the same prompt, nearer in score for higher levels (`offlineFoils()`) |
| Teach-back | `claim`: a student states a plausible mistake (often using the word you said); `grade` marks your correction 0–2 | A statement with the real meaning or a neighbour's meaning; you judge true or false |

## Consequences
- The bank lives in `localStorage` key `longtail:bank:v1`; tests in `tests/bank.test.ts`.
- Changing the weights changes how fast words return; the tests check direction (more interference → sooner), not exact days.
- Grades: recall fast (< 8 s) = 3, recall = 2, with hint = 1, wrong = 0.
