"""Mechanical checks for a kb-kit wiki. Usage: python check_wiki.py <vault> | --selftest

Checks: front matter, page types (read from the vault's CLAUDE.md), summary line,
broken links, raw files with no source page, pages missing from INDEX, orphans.
Exit code 1 if any problem is found. It checks bookkeeping, not whether claims are true.
"""
import re, sys, pathlib, tempfile

SPECIAL = {"INDEX", "log"}                       # navigation pages: no front matter needed
NOT_SOURCES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",          # images: attachments
               ".csv", ".pkl", ".npy", ".npz", ".dat", ".h5", ".pyc"}    # lab data: input for notebooks
JUNK = {"__MACOSX", "__pycache__", ".DS_Store"}   # OS and archive leftovers; "*_files" = saved-web-page assets
FM = re.compile(r"\A---\r?\n(.*?)\r?\n---\r?\n", re.S)


def check(root):
    root = pathlib.Path(root); wiki = root / "wiki"
    m = re.search(r"^type:\s*(.+?)\s*(#.*)?$", (root / "CLAUDE.md").read_text(encoding="utf-8"), re.M)
    if not m:
        return ["CLAUDE.md has no 'type: a | b' line in its page format"], {}
    types = {t.strip() for t in m.group(1).split("|")}
    pages = {p.stem: p for p in wiki.rglob("*.md")}
    texts = {n: p.read_text(encoding="utf-8") for n, p in pages.items()}
    problems, inbound = [], dict.fromkeys(pages, 0)
    for name, t in texts.items():
        for link in re.findall(r"\[\[([^\]|#]+)", t):
            link = link.strip()
            if link not in pages: problems.append(f"broken link [[{link}]] in {name}")
            elif link != name: inbound[link] += 1
        if name in SPECIAL: continue
        fm = FM.match(t)
        if not fm: problems.append(f"no front matter: {name}"); continue
        typ = (re.search(r"^type:\s*(\S+)", fm.group(1), re.M) or [None, None])[1]
        if typ not in types: problems.append(f"type '{typ}' not in schema: {name}")
        if not re.search(r"^updated:\s*\d{4}-\d{2}-\d{2}", fm.group(1), re.M): problems.append(f"no updated date: {name}")
        if typ == "concept" and re.search(r"^sources:\s*\[\s*\]", fm.group(1), re.M): problems.append(f"concept with no sources: {name}")
        body = [l for l in t[fm.end():].splitlines() if l.strip()]
        if len(body) < 2 or not body[0].startswith("# ") or not body[1].startswith("> "):
            problems.append(f"no '# Title' then '> summary': {name}")
    raws = {p.relative_to(root).as_posix() for p in (root / "raw").rglob("*")
            if p.is_file() and p.suffix.lower() not in NOT_SOURCES
            and not any(x in JUNK or x.endswith("_files") for x in p.relative_to(root).parts)}
    # raw: "file"  or  raw: ["file", "file"]  (one source made of several files, e.g. a template folder)
    covered = {r for t in texts.values() for line in re.findall(r"^raw:(.*)$", t, re.M) for r in re.findall(r'"([^"]+)"', line)}
    problems += [f"raw file not ingested: {r}" for r in sorted(raws - covered)]
    problems += [f"source page points to missing raw file: {r}" for r in sorted(covered - raws)]
    # Web Clipper's default folder is "Clippings" at the vault root: clips there never reach raw/
    problems += [f"clip outside raw/ (move it into raw/Clippings): {p.relative_to(root).as_posix()}"
                 for p in sorted((root / "Clippings").rglob("*.md"))]
    index = texts.get("INDEX", "")
    problems += [f"not in INDEX: {n}" for n in pages if n not in SPECIAL and f"[[{n}]]" not in index]
    problems += [f"orphan (no inbound links): {n}" for n, c in inbound.items() if c == 0 and n not in SPECIAL]
    stats = {"pages": len(pages), "raw files": len(raws), "TBD markers": sum(t.count("TBD") for t in texts.values())}
    return problems, stats


def selftest():
    with tempfile.TemporaryDirectory() as d:
        r = pathlib.Path(d)
        for f, t in {
            "CLAUDE.md": "type: source | concept   # comment\n",
            "raw/a.md": "x", "raw/assets/notes.pdf": "x", "raw/assets/fig.png": "x",
            "raw/__MACOSX/._a.md": "x", "raw/page_files/app.js": "x", "raw/lab/data.csv": "x",
            "raw/t/main.tex": "x", "raw/t/style.sty": "x", "Clippings/new.md": "x",
            "wiki/INDEX.md": "[[good]] [[src-a]] [[src-t]]",
            "wiki/src-t.md": '---\ntype: source\nraw: ["raw/t/main.tex", "raw/t/style.sty"]\nupdated: 2026-01-01\n---\n# T\n> s\n[[good]]\n',
            "wiki/src-a.md": '---\ntype: source\nraw: "raw/a.md"\nupdated: 2026-01-01\n---\n# A\n> s\n[[good]]\n',
            "wiki/good.md": "---\ntype: concept\nsources: [\"[[src-a]]\"]\nupdated: 2026-01-01\n---\n# G\n> s\n[[src-a]] [[src-t]]\n",
            "wiki/bad.md": "---\ntype: essay\nsources: []\n---\n# B\nno summary [[nowhere]]\n",
        }.items():
            (r / f).parent.mkdir(parents=True, exist_ok=True); (r / f).write_text(t, encoding="utf-8")
        problems, _ = check(r)
        expected = ["broken link [[nowhere]] in bad", "type 'essay' not in schema: bad", "no updated date: bad",
                    "no '# Title' then '> summary': bad", "raw file not ingested: raw/assets/notes.pdf",
                    "not in INDEX: bad", "orphan (no inbound links): bad",
                    "clip outside raw/ (move it into raw/Clippings): Clippings/new.md"]
        assert sorted(problems) == sorted(expected), f"selftest failed:\n{problems}"
    print("selftest OK: 8 planted faults found, 0 false alarms")


if __name__ == "__main__":
    if sys.argv[1:] == ["--selftest"]:
        selftest(); sys.exit(0)
    problems, stats = check(sys.argv[1] if len(sys.argv) > 1 else ".")
    print(", ".join(f"{v} {k}" for k, v in stats.items()))
    print("\n".join(problems) if problems else "OK: no problems")
    sys.exit(1 if problems else 0)
