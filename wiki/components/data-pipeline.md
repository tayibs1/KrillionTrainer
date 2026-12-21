---
type: component
sources: ["[[brief]]"]
updated: 2026-12-21
---
# Component: data pipeline
> A Python build (`tools/build_data.py`) turns the prompt catalogue into one JSON file per prompt, with every accepted answer, its meaning, example, synonyms, familiarity and score. It runs offline in about 20 seconds.

## Files
| File | Role |
|---|---|
| `tools/prompts_spec.py` | The 241 prompts and 9 packs: kind, WordNet roots, exclusions |
| `tools/expected.py` | Answers players expect; sense overrides; hand-written entries ([[data-source]]) |
| `tools/build_data.py` | Collect, filter, score ([[scoring]]), pick the gem, write JSON |
| `public/data/index.json` | Packs and prompt list (id, text, pack, kind, answer count) |
| `public/data/p/<id>.json` | One prompt: answers sorted from obvious to rarest |
| `tests/fixtures/expected.json` | Copy of the expected answers, for the tests |

## Answer record
`w` word, `k` match key, `z` [[zipf-frequency]], `d` definition, `ex` example, `pos` part of speech,
`syn` other words for the same meaning, `s` score. See `src/engine/types.ts`.

## Run it
`npm run data` (runs `tools/run-data.mjs`, which finds the venv on Windows or macOS/Linux), or `tools/.venv/Scripts/python tools/build_data.py --report` to print samples of every
prompt for review. The venv and the WordNet download live in `tools/.venv` and `tools/nltk_data` (git-ignored; see README).

## Checks
`tests/data.test.ts`: one file per prompt, unique sorted keys, keys equal `normalizeKey`, scores 0–100, gem present,
head words banned, expected answers accepted, a full year of daily runs valid.
