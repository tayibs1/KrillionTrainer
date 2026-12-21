---
source: the user's request in Claude Code, 2026-12-21 (second request, with three Krillion screenshots)
---
# AI direction and the descent (the user's words, lightly cleaned)

## The request

> i want this structure with how it goes deeper down the physics of that and how it works i want it exactly like that
> i also want to utilise llm https://github.com/tashfeenahmed/freellmapi this repo to get free ai powered something in
> there so maximise my ai powers to show how ai powered can improve and make things better

The screenshots showed a Krillion round: a depth counter, prompt squares and a score at the top; a boat on the surface;
the prompt card; the answer box with a round timer; then the answer sinking past tier lines and depth landmarks, a ruler
on the right, and a big result ("+100 PTS · sink 1,000m", the word's meaning, a button to go on).

## Setup answers

- Theme: an earth dig (a stone dropped down a borehole through rock layers), because Krillion's ocean, boat, krill,
  pixel art and text are its own identity. The descent physics, depth counter, ruler, landmarks and tier lines are kept.
- freellmapi: not installed yet.

## The AI direction (pasted by the user in answer to "Which AI features?")

Core idea: use LLMs for "semantic interference scheduling". Traditional schedulers (SM-2, FSRS) treat each word as an
isolated item. LECTOR (LLM-Enhanced Concept-based Test-Oriented Repetition) uses an LLM to judge semantic similarity
between words and adjusts review intervals. The user's note reports that LECTOR, over 100 simulated learners and 100
days, reached a 90.2% success rate against 88.4% for the best baseline (SSP-MMC), with most of the gain on semantically
similar concepts.

In the trainer: when a player answers "camera" instead of "endoscope" under time pressure, record that they are prone to
interference in that category. Next time, push "endoscope", "periscope" and "lens" into review, rather than testing
"camera" again.

Levels, from shallow to deep:
1. Semantic neighbourhood: for each missed rare word, a "semantic interference map": confusable neighbours, hypernyms and
   hyponyms, and false friends (look alike, mean something else). The player does not lack vocabulary; they lack
   retrieval paths. The AI builds the paths.
2. Personal forgetting curve with interference weighting: combine answer history with LLM similarity. If A and B are
   confused again and again, raise the interference penalty: space them apart, or put them together for contrastive review.
3. Learning by teaching: the AI makes a deliberate mistake ("endoscope means microscope") and the player corrects it and
   explains why.
4. Contextual ambiguity control (CAVES-style): generate near-miss distractors whose closeness grows with mastery
   ("laparoscope", "arthroscope" once "endoscope" is known).
5. Weakness tracking: the LLM groups the player's blanks by semantic category.

One-sentence summary from the note: do not use AI only to explain words; use it to work out which word this player
should review next and which words will confuse them.
