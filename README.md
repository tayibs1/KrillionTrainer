# Long Tail

A trainer for rarity word games like [Krillion](https://krillion.io/). Same mechanics: 7 prompts a day, 25 seconds each,
name one thing, rarer answers score more (up to 100 each, 700 a day). The difference is that it teaches. After every
answer you see the word's meaning, the rarer words you could have said, and a **deep dive** into every accepted answer,
from obvious to legendary, with meanings, examples and synonyms.

241 prompts in 9 packs, about 37,000 answers. Everything runs offline in your browser.

## Play

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5183.

| Mode | What it is |
|---|---|
| Today's run | 7 prompts, the same for everyone with this app, one run per day |
| Endless | Prompt after prompt until you press "End run" |
| Themed packs | 7 prompts from one area: animals, food, nature, things, people, ideas, synonyms ("shades"), verbs ("ways"), word parts |
| Archive | Play or review any day since 1 Dec 2026 |

Keys: **Enter** submits. A wrong answer lets you try again while the clock runs. A typo asks "Did you mean …?" and a
second Enter accepts. On the result screen, Enter goes to the next prompt.

Progress is saved in your browser (localStorage) only.

## How to use it to get better at Krillion

1. Play the daily run here *before* Krillion's, as a warm-up, so your brain is already reaching for rare words.
2. Open the deep dive on every prompt you found hard. Read the **Words worth learning**: they score well and you can
   really use them.
3. Drill the packs that match your weak spots. "Shades of meaning" and "Ways to do it" build general vocabulary fastest.
4. Under the clock, skip your first idea: it is usually the obvious one. Name the second or third.

## Folder map

| Folder | What is in it |
|---|---|
| `src/engine/` | Game logic (prompt choice, answer matching, tiers, saving) |
| `src/ui/` | Screens (React) |
| `public/data/` | The generated word lists the game plays against |
| `tools/` | The data build (Python), the prompt catalogue, the wiki checker |
| `tests/` | Engine tests and checks on the generated data |
| `raw/`, `wiki/`, `outputs/` | The project wiki (kb-kit): why it is built this way. Start at `wiki/INDEX.md`. |

## Change the prompts or the word data

You need this only to change the word lists; playing does not need Python.

1. Create the Python environment (first time only):

   ```powershell
   python -m venv tools/.venv
   ```

   ```powershell
   tools/.venv/Scripts/python -m pip install nltk wordfreq
   ```

   ```powershell
   New-Item -ItemType Directory -Force tools/nltk_data/corpora; curl.exe -L -o tools/nltk_data/corpora/wordnet.zip https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip
   ```

2. Edit `tools/prompts_spec.py` (prompts) or `tools/expected.py` (answers that must be accepted).
3. Rebuild and test:

   ```powershell
   npm run data
   ```

   ```powershell
   npm test
   ```

## Talk to Claude about it

| Say | Claude does |
|---|---|
| "Why does X work this way?" | Answers from `wiki/`, with links |
| "Krillion accepted *word* but Long Tail didn't" | Adds it to `tools/expected.py`, rebuilds, tests |
| "Add a prompt for *topic*" | Adds it to the catalogue, reviews the answer list, rebuilds |
| "compile" | Reads new files you dropped in `raw/` into the wiki |
| "lint" | Checks the wiki for broken links and stale claims |

## Credits

Meanings and answer sets: [WordNet 3.0](https://wordnet.princeton.edu/) (Princeton University), via NLTK.
Word familiarity: [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer). Mechanics inspired by Krillion. This is
an independent fan-made trainer with its own name and look, and it is not affiliated with Krillion.
