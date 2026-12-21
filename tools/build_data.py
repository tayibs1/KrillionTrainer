"""Build the answer sets the game plays against.

Usage (from the project root):
    tools/.venv/Scripts/python tools/build_data.py            # write public/data/
    tools/.venv/Scripts/python tools/build_data.py --report   # also print samples per prompt

Inputs: WordNet 3.0 (NLTK, in tools/nltk_data) for answers and meanings,
wordfreq for how familiar each answer is. Output: public/data/index.json and
public/data/p/<prompt-id>.json, plus tests/fixtures/expected.json for the tests.
Scores are computed here, once (see score() and wiki/decisions/scoring.md); the app only reads them.
key() must stay equal to normalizeKey() in src/engine/match.ts (tests/data.test.ts checks this).
"""
import json, math, os, re, sys, unicodedata, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
os.environ.setdefault("NLTK_DATA", str(ROOT / "tools" / "nltk_data"))
sys.path.insert(0, str(ROOT / "tools"))

from nltk.corpus import wordnet as wn  # noqa: E402
from wordfreq import zipf_frequency    # noqa: E402
from prompts_spec import PACKS, PROMPTS  # noqa: E402
from expected import EXPECTED, MANUAL, SENSES  # noqa: E402

OUT = ROOT / "public" / "data"
MIN_ANSWERS = 10
ALLOWED = re.compile(r"^[A-Za-z][A-Za-z' .\-]*[A-Za-z.]$")
DATA_VERSION = 1


def key(s: str) -> str:
    """Matching key. Must equal normalizeKey() in src/engine/match.ts."""
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if "a" <= c <= "z")


def display(lemma_name: str) -> str:
    return lemma_name.replace("_", " ")


# Function words that WordNet lists as rare senses ("in" = inch, "are" = unit of area, "go" = the game).
STOPWORDS = set("""a an the in on at to of by for as is are be am was were he she it we us me my no so
or if do go up out off its his her him our they them this that these those then than and but not all any one
two get got put set let say see own who why how what when where which""".split())
_genus_cache = {}


def _genus_synset(s) -> bool:
    return any("genus" in h.name() for h in s.hypernyms())


def is_genus(word: str, first_sense_only: bool = False) -> bool:
    """True if WordNet knows the word as a biological genus (its hypernym is e.g. amphibian_genus.n.01)."""
    ck = (word, first_sense_only)
    if ck not in _genus_cache:
        ss = wn.synsets(word, "n")
        if first_sense_only:
            ss = ss[:1]
        _genus_cache[ck] = any(_genus_synset(s) for s in ss)
    return _genus_cache[ck]


def is_binomial(first: str, second: str) -> bool:
    """'Bufo marinus', 'Panthera leo': a genus name, or a second word that is not English."""
    if is_genus(first) or wn.synsets("genus_" + first.lower()):
        return True
    return not wn.synsets(second) and zipf_frequency(second, "en") < 1.5


def ok_form(text: str) -> bool:
    if not ALLOWED.match(text) or len(text) > 30 or len(text.split()) > 3:
        return False
    k = key(text)
    if len(k) < 3 or text.lower() in STOPWORDS:
        return False
    if len(k) <= 3 and any(c.isupper() for c in text):        # symbols and abbreviations: Unq, KBO
        return False
    if len(k) <= 4 and any(c.isupper() for c in text[1:]):   # abbreviations: OR, BAR, S.U.V.
        return False
    if "." in text and len(k) <= 5:
        return False
    words = text.split()
    # Latin binomials ("Bufo americanus") and bare genus names are not answers a player would type
    if len(words) > 1 and words[0][0].isupper() and words[1].islower() and is_binomial(words[0], words[1]):
        return False
    if len(words) == 1 and is_genus(text, first_sense_only=True):
        return False
    return True


def zipf(text: str) -> float:
    return round(zipf_frequency(text, "en"), 2)


def example_for(synset, word):
    exs = synset.examples()
    for e in exs:
        if word.lower() in e.lower():
            return e
    return exs[0] if exs else ""


EXPANSIONS = []


def _near(syn, pos, depth=3):
    """The synset plus its ancestors (verbs: hypernyms; adjectives: similar-to heads and also-see)."""
    out, frontier = {syn}, [syn]
    for _ in range(depth):
        nxt = []
        for s in frontier:
            rel = s.hypernyms() if pos == "v" else s.similar_tos() + s.also_sees()
            for r in rel:
                if r not in out:
                    out.add(r)
                    nxt.append(r)
        frontier = nxt
    return out


def closest_sense(word, pos, roots, overrides):
    """Pick the sense of `word` nearest the prompt's roots. Returns (synset, how)."""
    if word in overrides:
        return wn.synset(overrides[word]), "override"
    name = word.replace(" ", "_")
    cands = [s for s in wn.synsets(name, pos) if any(l.name().lower() == name.lower() for l in s.lemmas())]
    if not cands:
        return None, ""
    root_near = set()
    for r in roots:
        root_near |= _near(r, pos, 2)
    best, best_score = None, 0
    for i, c in enumerate(cands):
        overlap = len(_near(c, pos, 3) & root_near)
        if overlap > best_score:
            best, best_score = c, overlap
    if best is not None:
        return best, f"near:{best_score}"
    return cands[0], "FIRST-SENSE"


def collect(spec):
    """Return {key: (display, synset)} for one prompt, in discovery order."""
    kind = spec["kind"]
    found = {}

    def add(lemma_name, synset):
        text = display(lemma_name)
        if not ok_form(text):
            return
        k = key(text)
        if k not in found:
            found[k] = (text, synset)

    if kind == "pattern":
        rx = re.compile(spec["regex"])
        names = sorted({n for n in wn.all_lemma_names() if rx.match(n)})
        for n in names:
            syns = wn.synsets(n)
            # skip words WordNet only knows as a capitalised name (e.g. a place)
            syns = [s for s in syns if any(l.name() == n for l in s.lemmas())]
            if syns:
                add(n, syns[0])
        return found

    roots = [wn.synset(r) for r in spec["roots"]]
    root_keys = {key(display(l.name())) for r in roots for l in r.lemmas()}

    if kind in ("category", "ways"):
        # ways prompts stay shallow: deep verb trees drift ("touch" -> "get", "work")
        depth = spec.get("depth", 2 if kind == "ways" else 99)
        cut = {wn.synset(x) for x in spec.get("exclude_roots", [])}
        seen, frontier = [], list(roots)
        for _ in range(depth):
            nxt = []
            for s in frontier:
                for h in s.hyponyms() + (s.instance_hyponyms() if spec.get("instances") else []):
                    if h in cut or h in seen:
                        continue
                    seen.append(h)
                    nxt.append(h)
            frontier = nxt
        for s in seen:
            for l in s.lemmas():
                add(l.name(), s)
        if kind == "ways":
            # the base verb itself is not an answer, but its plain synonyms are good ones
            for r in roots:
                for l in r.lemmas():
                    add(l.name(), r)
    elif kind == "shades":
        syns = []
        for r in roots:
            syns.append(r)
            syns.extend(r.similar_tos())
            if spec.get("also", True):
                for a in r.also_sees():
                    if a.pos() in ("a", "s"):
                        syns.append(a)
        for s in syns:
            for l in s.lemmas():
                add(l.name(), s)
    else:
        raise ValueError(kind)

    # Common answers WordNet files elsewhere: add the closest sense of each (see tools/expected.py).
    pos = {"ways": "v", "shades": "a"}.get(kind)
    for word in EXPECTED.get(spec["id"], "").split():
        if key(word) in found or not pos:
            continue
        if any(key(m[0]) == key(word) for m in MANUAL.get(spec["id"], [])):
            continue
        syn, how = closest_sense(word, pos, roots, SENSES.get(spec["id"], {}))
        if syn is None:
            EXPANSIONS.append(f"{spec['id']}: {word} -> NOT IN WORDNET")
            continue
        for l in syn.lemmas():
            add(l.name(), syn)
        EXPANSIONS.append(f"{spec['id']}: {word} -> {syn.name()} [{how}] {syn.definition()[:60]}")

    for word, mpos, definition, example in MANUAL.get(spec["id"], []):
        found.setdefault(key(word), (word, {"d": definition, "ex": example, "pos": mpos}))

    # The prompt's own head word is never an answer: "a fish" -> not "fish",
    # "a way to walk" -> not "walk", "a word meaning happy" -> not "happy".
    banned = {key(spec["id"].split("-")[0])} | {key(x) for x in spec.get("exclude", [])}
    if kind == "category":
        banned |= root_keys
    if kind == "ways":
        # every word of "a way to trick or deceive" is off limits ("trick", "deceive")
        banned |= {key(w) for w in spec["text"].split(" to ", 1)[1].split() if len(key(w)) >= 3}
    rx = re.compile(spec["exclude_regex"]) if spec.get("exclude_regex") else None
    return {k: v for k, v in found.items() if k not in banned and not (rx and rx.search(v[0].lower()))}


def score(z: float, rank: int, n: int) -> int:
    """0-100. Half absolute rarity (zipf 6+ = 0, zipf 1 or less = 100), half rank in this set."""
    absolute = min(max((6.0 - z) / 5.0, 0.0), 1.0) * 100
    within = (math.log(rank) / math.log(n) * 100) if n > 1 else 100
    return int(round(0.55 * absolute + 0.45 * within))


def build_prompt(spec):
    found = collect(spec)
    rows = []
    for k, (text, syn) in found.items():
        if isinstance(syn, dict):  # a hand-written entry from tools/expected.py
            rows.append({"w": text, "k": k, "z": zipf(text), "d": syn["d"], "ex": syn["ex"], "pos": syn["pos"],
                         "syn": []})
            continue
        others = [display(l.name()) for l in syn.lemmas() if key(display(l.name())) != k]
        rows.append({
            "w": text,
            "k": k,
            "z": zipf(text),
            "d": syn.definition(),
            "ex": example_for(syn, text),
            "pos": syn.pos().replace("s", "a"),
            "syn": [o for o in others if ok_form(o)][:4],
        })
    n = len(rows)
    zs = sorted((r["z"] for r in rows), reverse=True)
    for r in rows:
        rank = 1 + sum(1 for z in zs if z > r["z"])
        r["s"] = score(r["z"], rank, n)
    rows.sort(key=lambda r: (r["s"], -r["z"], r["w"].lower()))
    gem = pick_gem(rows)
    return rows, gem


def pick_gem(rows):
    """The answer most worth learning: rare enough to score well, common enough to be usable."""
    cands = [r for r in rows if 1.5 <= r["z"] <= 3.2 and r["s"] >= 55 and " " not in r["w"]
             and r["w"].islower() and not wn.synsets("genus_" + r["w"])]
    if not cands:
        cands = [r for r in rows if r["z"] >= 1.0 and r["s"] >= 50]
    if not cands:
        return None
    best = max(cands, key=lambda r: (r["s"] // 10, r["z"]))
    return best["k"]


def main():
    report = "--report" in sys.argv
    (OUT / "p").mkdir(parents=True, exist_ok=True)
    index, skipped, ids = [], [], set()
    for spec in PROMPTS:
        assert spec["id"] not in ids, f"duplicate id {spec['id']}"
        ids.add(spec["id"])
        try:
            rows, gem = build_prompt(spec)
        except Exception as e:  # a bad synset name in the spec
            skipped.append(f"{spec['id']}: {e}")
            continue
        if len(rows) < MIN_ANSWERS:
            skipped.append(f"{spec['id']}: only {len(rows)} answers")
            continue
        payload = {"id": spec["id"], "text": spec["text"], "pack": spec["pack"], "kind": spec["kind"],
                   "gem": gem, "answers": rows}
        (OUT / "p" / f"{spec['id']}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
                                                     encoding="utf-8")
        index.append({"id": spec["id"], "text": spec["text"], "pack": spec["pack"], "kind": spec["kind"],
                      "n": len(rows)})
        if report:
            common = ", ".join(f"{r['w']}({r['s']})" for r in rows[:8])
            mid = rows[len(rows) // 2: len(rows) // 2 + 5]
            rare = ", ".join(f"{r['w']}({r['s']})" for r in rows[-5:])
            print(f"\n[{spec['id']}] {spec['text']}  n={len(rows)} gem={gem}")
            print("  common:", common)
            print("  middle:", ", ".join(f"{r['w']}({r['s']})" for r in mid))
            print("  rare:  ", rare)
    # drop stale files for prompts that no longer exist
    keep = {p["id"] for p in index}
    for f in (OUT / "p").glob("*.json"):
        if f.stem not in keep:
            f.unlink()
    packs = [dict(p, count=sum(1 for i in index if i["pack"] == p["id"])) for p in PACKS]
    (OUT / "index.json").write_text(json.dumps({"version": DATA_VERSION, "packs": packs, "prompts": index},
                                               ensure_ascii=False, indent=1), encoding="utf-8")
    # the answers players expect, for tests/data.test.ts
    expected = {pid: words.split() for pid, words in EXPECTED.items()}
    for pid, entries in MANUAL.items():
        expected.setdefault(pid, []).extend(e[0] for e in entries)
    fixture = ROOT / "tests" / "fixtures" / "expected.json"
    fixture.parent.mkdir(parents=True, exist_ok=True)
    fixture.write_text(json.dumps(expected, indent=1), encoding="utf-8")
    total = sum(p["n"] for p in index)
    print(f"\nwrote {len(index)} prompts, {total} answers to {OUT}")
    if report:
        print("\nEXPANSIONS:\n  " + "\n  ".join(EXPANSIONS))
    if skipped:
        print("SKIPPED:\n  " + "\n  ".join(skipped))
    return 0


if __name__ == "__main__":
    sys.exit(main())
