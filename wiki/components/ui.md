---
type: component
sources: ["[[brief]]", "[[krillion-rules]]", "[[ai-direction]]"]
updated: 2026-12-21
---
# Component: UI
> React screens in `src/ui/`, routed by the URL hash. The teaching happens on the reveal screen and in the deep dive, the feature the user asked for ([[brief]]).

| Screen | File | Route |
|---|---|---|
| Home: how to play, daily button, modes | `Home.tsx` | `#/` |
| Game: intro → play → drop → reveal → summary, inside the dig scene ([[dig-theme]]) | `Game.tsx`, `DigScene.tsx` | `#/daily[/date]`, `#/endless`, `#/pack/<id>` |
| Semantic maps of missed words, below the reveal | `SemanticMap.tsx` | inside Game |
| Review and Coach ([[review-and-coach]]) | `Review.tsx`, `Coach.tsx` | `#/review`, `#/coach` |
| Reveal (below the scene): your word, the [[zipf-frequency]] curve, the gem and rarer words | `Reveal.tsx` | inside Game |
| Deep dive: every answer by tier, search words or meanings, click for meaning/example/synonyms | `DeepDive.tsx` | Reveal and Summary |
| Summary: total, tier squares, each answer with its gem, copy result | `Summary.tsx` | end of a run |
| Packs, Archive | `Packs.tsx`, `Archive.tsx` | `#/packs`, `#/archive` |

## Play details
- The clock starts on "Start", not on page load. Last 5 seconds turn the ring and bar red.
- Enter submits; a wrong answer shakes the box and keeps focus; a typo asks "Did you mean …?" ([[answer-matching]]).
- Pass gives 0. Enter on the reveal screen goes to the next prompt (ignored for 0.6 s, so a held key cannot skip it).
- The dig scene is always dark earth; the pages below it follow the system light or dark theme. Tier colours match across both ([[scoring]]).
- The look follows [[original-identity]].
