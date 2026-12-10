#!/usr/bin/env python3
"""
Rebuild public/fonts/material-symbols-outlined.woff2 as a subset that contains
only the Material Symbols icons this codebase actually uses.

Why: the full variable font is ~4 MB. Every icon rendered with the
`material-symbols-outlined` class is a *ligature* (the text "lock" draws the
lock glyph), so a subset must keep exactly the ligatures in use — and an icon
added later that is NOT in the subset renders as its plain-text name.

**Re-run this after adding a new icon name anywhere in src/.**

How it works:
  1. downloads Google's official list of Material Symbols names;
  2. collects every lowercase token in src/**/*.ts(x) that is one of them
     (a superset is harmless — a few extra glyphs cost bytes, not correctness);
  3. asks the Google Fonts CSS2 API for that subset at the axes globals.css uses
     (opsz 24, wght 400, GRAD 0, FILL 0..1 for `.fill-1`);
  4. verifies every collected name has a ligature in the result (needs
     fontTools: `pip install fonttools brotli`), then writes the file.

Usage:  python3 scripts/subset-icon-font.py
"""
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "fonts" / "material-symbols-outlined.woff2"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as res:
        return res.read()


def official_names() -> set[str]:
    raw = fetch("https://fonts.google.com/metadata/icons?incomplete=1&key=material_symbols").decode()
    meta = json.loads(raw[raw.index("{"):])
    return {
        icon["name"]
        for icon in meta["icons"]
        if "Material Symbols Outlined" not in set(icon.get("unsupported_families", []))
    }


def used_tokens() -> set[str]:
    tokens: set[str] = set()
    quoted = re.compile(r"""(?:["'`>]|\s)([a-z][a-z0-9_]{1,48})(?=["'`<]|\s*<)""")
    bare = re.compile(r">\s*\n\s*([a-z][a-z0-9_]{1,48})\s*\n\s*<")
    for path in (ROOT / "src").rglob("*"):
        if path.suffix not in (".ts", ".tsx"):
            continue
        text = path.read_text(errors="ignore")
        tokens.update(m.group(1) for m in quoted.finditer(text))
        tokens.update(m.group(1) for m in bare.finditer(text))
    return tokens


def main() -> int:
    names = sorted(used_tokens() & official_names())
    print(f"{len(names)} icon names in use")
    query = urllib.parse.urlencode(
        {
            "family": "Material Symbols Outlined:opsz,wght,FILL,GRAD@24,400,0..1,0",
            "icon_names": ",".join(names),
            "display": "block",
        },
        safe=":,@.",
    )
    css = fetch(f"https://fonts.googleapis.com/css2?{query}").decode()
    match = re.search(r"url\((https://[^)]+)\)", css)
    if not match:
        print("No font URL in the CSS response:\n" + css, file=sys.stderr)
        return 1
    font = fetch(match.group(1))

    try:
        import io
        from fontTools.ttLib import TTFont

        f = TTFont(io.BytesIO(font))
        rev: dict[str, str] = {}
        for cp, glyph in f.getBestCmap().items():
            rev.setdefault(glyph, chr(cp))
        ligatures: set[str] = set()
        for lookup in f["GSUB"].table.LookupList.Lookup:
            for sub in lookup.SubTable:
                if sub.LookupType == 7:
                    sub = sub.ExtSubTable
                if sub.__class__.__name__ != "LigatureSubst":
                    continue
                for first, ligset in sub.ligatures.items():
                    for lig in ligset:
                        try:
                            ligatures.add("".join(rev[g] for g in [first, *lig.Component]))
                        except KeyError:
                            pass
        missing = [n for n in names if n not in ligatures]
        if missing:
            print(f"Refusing to write: missing ligatures for {missing}", file=sys.stderr)
            return 1
        print("verified: every icon has its ligature")
    except ImportError:
        print("fontTools not installed — skipped ligature verification")

    OUT.write_bytes(font)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(font):,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
