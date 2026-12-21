<!-- kb-kit schema v0.1. This is the rulebook Claude reads every session. Edit it freely. -->
# Long Tail (Krillion trainer)

## What this is
A local web app that trains a player for rarity word games like Krillion (https://krillion.io/): name one thing that fits a
prompt in 25 seconds, where rarer answers score more. After every answer it teaches: the meaning of the word, the rarer
words that would have scored more, and a deep dive into every accepted answer from obvious to legendary.
The wiki next to the code records why it is built the way it is.

- **Profile:** engineering
- **Deadline:** none
- **Viewer:** any Markdown viewer (Obsidian-style `[[links]]`)

## The app (read this before you change code)

| Command | What it does |
|---|---|
| `npm install` | Install the app's dependencies (first time only). |
| `npm run dev` | Run the app at http://localhost:5183. |
| `npm test` | Engine tests and checks on the generated data. |
| `npm run build` | Type-check and build `dist/`. |
| `npm run data` | Rebuild `public/data/` from WordNet + wordfreq (needs the Python venv, see README). |

- Optional AI: a local freellmapi router, reached through `tools/ai-proxy.ts` (Vite middleware). Settings in
  `.env.local` (git-ignored; template `.env.example`). `FREELLM_MOCK=1` gives canned replies for testing.
  The AI never judges game answers ([[ai-layer]]).

- Prompt catalogue: `tools/prompts_spec.py`. Expected answers and hand-written fixes: `tools/expected.py`.
- Data build: `tools/build_data.py` → `public/data/index.json` and `public/data/p/<id>.json`.
- Engine (pure, tested): `src/engine/`. UI (React): `src/ui/`. AI tasks: `src/ai/tasks.ts`.
- After you change the data rules, run `npm run data`, then `npm test`. Both must pass.
- The app has its own name and look. Do not copy Krillion's name, art, ocean theme or text ([[original-identity]]).

## Folders

| Folder | Who writes it | Rule |
|---|---|---|
| `raw/` | The user | Never edit, rename or move. This is the source of truth. |
| `wiki/` | Claude only | Compiled knowledge. The user reads it and rarely edits it. |
| `outputs/` | Claude | Answers, reports, slides, plots. Name files `YYYY-MM-DD-topic.ext`. |

Inside `wiki/`:
- `INDEX.md`: every page, one line each, grouped by folder. **Read it first, every session.**
- `sources/`: one page per raw file.
- `concepts/`: one page per idea.
- `overview.md`: the big picture, an evolving synthesis of everything ingested. Update it at every ingest.
- `log.md`: an append-only timeline with one entry per workflow, in the form `## [YYYY-MM-DD] ingest | Title`. `grep "^## \[" wiki/log.md | tail -5` shows the last five entries.
- `decisions/`: one page per decision: context, options, choice, consequences.
- `components/`: one page per part of the system.

## Page format

```markdown
---
type: overview | source | concept | decision | component
raw: "raw/<file>"        # source pages only
sources: ["[[page]]"]    # the source pages this page relies on
updated: YYYY-MM-DD
---
# Title
> Summary in 2–3 sentences. A reader who stops here still gets the point.

Body.
```

- **Filenames:** kebab-case and unique across the whole wiki, so that `[[name]]` links work.
- **Sourcing:** each claim cites a source page, like this: `... ([[brief]])`. A claim from Claude's general knowledge gets the label *(general knowledge)*. A claim about the code cites `path/file` (the code is the source of truth). A claim with no source and no label is a bug.
- **No stubs.** Create a concept page only when the concept appears in two or more sources, or is central to the purpose.
- **Writing style:** about 80% ASD-STE100. Write short sentences (procedures max 20 words, descriptions max 25). Use the active voice and one topic per paragraph. Use the same word for the same thing every time. Use lists and tables for complex content. Technical terms are allowed.

## Workflows

### Ingest
There are two modes:
- **"ingest <file>"**: one source, done with the user. Tell them the key takeaways and ask what to emphasize. Then write the pages.
- **"compile"**: all new files, in batches of up to 10, with a report after each batch.

1. Find new files: a file anywhere under `raw/` (search subfolders too) that no source page names in its `raw:` field.
2. Read each file fully. Read the text first, then view its images separately. Write `sources/<name>.md` with a summary, the key points, and links to concepts.
3. Update every concept page that the source touches. One source often touches many pages. Create new concept pages only under the "no stubs" rule.
4. When a source contradicts a page, do not overwrite the old claim. Add a `> [!warning] Conflict` callout that gives both claims and their sources. If the profile ranks sources, say which claim wins and why.
5. Update `overview.md` and `INDEX.md`. Append an `ingest` entry to `log.md`. Run `python tools/check_wiki.py .` and fix every problem it reports.
6. Report what you added, what changed, any conflicts, and questions for the user.

### Query (the user asks a question)
1. Read `INDEX.md`. Then read the relevant pages. Go to `raw/` only when the wiki is thin.
2. Answer with links to the pages you used. Say what the wiki does not cover. Label general knowledge.
3. Use the format that is easiest to understand: short text → diagram (mermaid) → table → a file in `outputs/` (HTML, Marp slides, plot).
4. If the answer adds knowledge, offer to file it back. Append a `query` entry to `log.md`.

### File back (the user agrees)
Put new facts into the relevant concept pages, with their sources. Keep the full answer in `outputs/`. Append a `file-back` entry to `log.md`. Never file back a claim that has no source unless it has the *(general knowledge)* label.

### Lint (the user says "lint", or after every ~10 ingests)
First run `python tools/check_wiki.py .`: it finds the mechanical problems (front matter, page types, broken links, orphans, raw files that are not ingested, pages missing from the index, `TBD` markers). Then read the pages to find what a script cannot: contradictions, unsourced claims, concepts named in two or more pages that have no page of their own, raw files that are not ingested, and pages that newer sources make out of date. Write the report to `outputs/YYYY-MM-DD-lint.md`. Fix mechanical problems (links, index). Ask before you change the meaning of a page. Suggest three new questions or pages, and sources that would fill the gaps. The user clips those sources into `raw/`: never fill a gap with an unsourced claim. Append a `lint` entry to `log.md`.

## Profile rules
- The code is the source of truth. Wiki pages point to `path/file:line` or to a named function. They do not copy code.
- When the code and the wiki disagree, the code wins. Fix the wiki and record the fix in the lint report.
- Every change to the app that makes a decision (data source, scoring, matching, modes) gets a `decisions/` page or an update to one.
- Starter questions: "Why was X built this way?" "What breaks if we change Y?"

## Working with the user
- Do the work; explain briefly why, not only what. The user is a player first: describe effects in game terms.
- State your assumptions. Ask when the sources conflict or the request is not clear. Push back when a request is a bad idea.
- Do the smallest thing that does the job. Do not add pages, folders or tools that nobody asked for.

## Constraints
- Do not copy Krillion's name, artwork, theme, text or prompts. Mechanics are fine; identity is not ([[original-identity]]).
- Do not play the user's Krillion daily run or accept cookie banners on their behalf when researching the site.
- All word data stays offline and free: no paid APIs. AI is an optional add-on through free tiers, and every AI
  feature needs an offline fallback.
- Never commit `.env.local` or any key.

## Version control
- After each ingest, file back or lint, commit the changes. The message names the workflow and lists the pages added or changed, for example `ingest: 3 sources, 5 concepts updated`.
- Push only when the user asks.
- Never rewrite history (no amend, rebase or force push) unless the user asks.

## Adding sources (for the user)
- **Files** (notes, screenshots of Krillion rounds, word lists): drop them into `raw/`. Do not rename or organize them.
- **Web pages:** clip them with the Obsidian Web Clipper into `raw/Clippings`, or paste the text into a `.md` file in `raw/` with the URL at the top.
- Then tell Claude "compile".

## Kit feedback
When you learn something that would help any knowledge base, tell the user and offer to add it to kb-kit's `LESSONS.md`.
