# Long Tail

A trainer for rarity word games like [Krillion](https://krillion.io/). Same mechanics: 7 prompts a day, 25 seconds each,
name one thing, rarer answers score more (up to 100 each, 700 a day), and every point digs your stone 20 m deeper down a
borehole, past real landmarks, to 14,000 m for a perfect day. The difference is that it teaches:

- After every answer: the word's meaning, the rarer words you could have said, and a **deep dive** into every accepted
  answer, from obvious to legendary, with meanings, examples and synonyms.
- A **map** of each missed word: a cue to reach it next time, and the words that get in the way.
- A **review bank** of the rare words you missed, scheduled by *interference*: the easy word you said instead tells it
  which rare words you keep crowding out. Those come back first, and words you mix up are tested side by side.
- A **coach** that shows where you go blank, and (with AI) why.

241 prompts in 9 packs, about 37,000 answers. The game runs offline in your browser. AI is optional and free: see below.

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
| Review | The rare words you missed: multiple choice, recall, and "teach it back" |
| Coach & AI | Your weak packs, the easy words that block rare ones, AI diagnosis, AI setup |

Keys: **Enter** submits. A wrong answer lets you try again while the clock runs. A typo asks "Did you mean …?" and a
second Enter accepts. On the result screen, Enter goes to the next prompt.

Progress is saved in your browser (localStorage) only. The ♪ button turns the sound off.

## Turn on the AI (optional, free)

The AI runs through [freellmapi](https://github.com/tashfeenahmed/freellmapi), a router you run on your own machine that
pools the free tiers of many LLM providers behind one endpoint. With it on, the app:

| Feature | What the AI does |
|---|---|
| Word maps | Writes a retrieval cue for each missed word, how it differs from what you said, confusable words, false friends |
| Interference | Rates how strongly the word you said blocks each rare word (0–1), which sets the review order |
| Near-miss choices | Writes multiple-choice options that get closer as you learn a word |
| Teach it back | Plays a student who gets the word subtly wrong; grades your correction |
| Diagnosis | Reads your stats and names the patterns behind your blanks, with drills (uses freellmapi's `fusion` model) |

The AI never accepts or rejects game answers. Without it, every feature falls back to the word lists.

1. Install freellmapi (Docker, or the Windows app from the Microsoft Store) and open its dashboard at http://localhost:3001.
2. Add free provider keys on its **Keys** page. Copy the unified key from the page header.
3. Create your settings file and paste the key into `FREELLM_API_KEY`:

   ```powershell
   Copy-Item .env.example .env.local
   ```

4. Restart `npm run dev`. The **Coach & AI** page shows the status.

The key stays on your machine: the app's dev server adds it to each request, and the browser never sees it. `.env.local`
is ignored by git. To try the AI screens without any keys, put `FREELLM_MOCK=1` in `.env.local` (canned replies marked
"[mock]"). The AI needs `npm run dev` or `npm run preview`; a plain copy of `dist/` plays without AI.

## How to use it to get better at Krillion

1. Play the daily run here *before* Krillion's, as a warm-up, so your brain is already reaching for rare words.
2. Open the deep dive on every prompt you found hard. Read the **Words worth learning**: they score well and you can
   really use them. Read the map's "next time" cue: it is the route to that word under the clock.
3. Clear your **Review** queue each day. It puts first the words your easy answers keep blocking.
4. Drill the packs the **Coach** shows as weakest. "Shades of meaning" and "Ways to do it" build general vocabulary fastest.
5. Under the clock, skip your first idea: it is usually the obvious one. Name the second or third.

## Folder map

| Folder | What is in it |
|---|---|
| `src/engine/` | Game logic (prompt choice, answer matching, tiers, saving, the dig physics, the word bank) |
| `src/ui/` | Screens (React), including the dig scene (canvas) |
| `src/ai/` | The optional AI: client, task prompts and checks |
| `public/data/` | The generated word lists the game plays against |
| `tools/` | The data build (Python), the prompt catalogue, the wiki checker, the AI proxy and mock |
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
Word familiarity: [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer). Optional AI routing:
[freellmapi](https://github.com/tashfeenahmed/freellmapi). Mechanics inspired by Krillion. This is
an independent fan-made trainer with its own name and look, and it is not affiliated with Krillion.
