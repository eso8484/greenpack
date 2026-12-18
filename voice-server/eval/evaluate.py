"""How well does each listener understand real shoppers? Word and character
error rates per language, from recordings by native speakers.

Layout (see PHRASES.md for what to record):

  recordings/
    ha/  amina-01.m4a   amina-01.txt     ← what she actually said, in Hausa spelling
         amina-01.en.txt                 ← optional: what it means in English
    yo/  …
    ig/  …
    en/  …   (English and Pidgin)

Run it on the GPU box, inside the image (the models are already in ./models):

  docker compose run --rm -v "$PWD/eval:/eval" voice \\
      python /eval/evaluate.py /eval/recordings --engines omnilingual,naijavox --translate --csv /eval/results.csv

(Add --pidgin to score the en/ recordings as Pidgin rather than English.)

An engine can be given as name[@option][+hints]:
  omnilingual@omniASR_LLM_7B_v2   another Omnilingual model card
  naijavox@pcm                    NaijaVox told that "en" is Pidgin
  naijavox+hints                  with the store's food names (hints.txt) as hints
Clips with a <name>.kw.txt (make_domain_set.py) are also scored on the shop
words that came back ("kw"). --limit N tries N clips per language, chosen at
random (--seed) — the public sets in prepare_public.py have hundreds.

It loads one listener at a time and frees it before the next, so it can run
beside the server on a 24 GB GPU; on a smaller one, stop the server first
(docker compose stop voice).

WER is reported twice: as written, and with tone marks and other diacritics
removed ("nd"), because Yorùbá and Igbo spelling varies more than the meaning
does. With --translate, the listener's text is translated to English with
MADLAD and printed beside the speaker's own English (if given), which is the
question that matters for the shop: did the meaning survive? Clips with a
<name>.enkw.txt are scored on it twice: the English of what was really said
(the translator alone) and the English of what the listener heard (both).

The recordings are people's voices: keep them on the GPU box, out of git
(recordings/ is ignored), and delete them when you are done.
"""

from __future__ import annotations

import argparse
import csv
import gc
import os
import re
import sys
import time
import unicodedata
from dataclasses import dataclass

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

AUDIO_EXTS = (".wav", ".m4a", ".mp3", ".ogg", ".opus", ".aac", ".flac", ".webm", ".amr", ".3gp")
LANGS = ("en", "ha", "yo", "ig")


@dataclass
class Clip:
    lang: str
    name: str
    audio_path: str
    reference: str
    english: str | None
    keywords: list[list[str]] | None = None
    en_keywords: list[list[str]] | None = None


def normalize(text: str, strip_marks: bool = False) -> list[str]:
    text = unicodedata.normalize("NFC", text.lower())
    if strip_marks:
        text = "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")
    text = re.sub(r"[^\w\s']", " ", text)
    return text.split()


def edit_distance(a: list, b: list) -> int:
    previous = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        current = [i]
        for j, y in enumerate(b, 1):
            current.append(min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (x != y)))
        previous = current
    return previous[-1]


def find_clips(root: str, only: set[str]) -> list[Clip]:
    clips = []
    for lang in LANGS:
        folder = os.path.join(root, lang)
        if lang not in only or not os.path.isdir(folder):
            continue
        for entry in sorted(os.listdir(folder)):
            stem, ext = os.path.splitext(entry)
            if ext.lower() not in AUDIO_EXTS:
                continue
            ref_path = os.path.join(folder, stem + ".txt")
            if not os.path.exists(ref_path):
                print(f"skip {lang}/{entry}: no {stem}.txt beside it", file=sys.stderr)
                continue
            with open(ref_path, encoding="utf-8") as f:
                reference = f.read().strip()
            english = None
            en_path = os.path.join(folder, stem + ".en.txt")
            if os.path.exists(en_path):
                with open(en_path, encoding="utf-8") as f:
                    english = f.read().strip()
            keywords, en_keywords = None, None
            for suffix in (".kw.txt", ".enkw.txt"):
                kw_path = os.path.join(folder, stem + suffix)
                if os.path.exists(kw_path):
                    with open(kw_path, encoding="utf-8") as f:
                        groups = [line.strip().split("|") for line in f if line.strip()]
                    if suffix == ".kw.txt":
                        keywords = groups
                    else:
                        en_keywords = groups
            clips.append(Clip(lang, stem, os.path.join(folder, entry), reference, english, keywords, en_keywords))
    return clips


def keywords_found(keywords: list[list[str]], heard: str) -> int:
    """How many of the shop words came back (any accepted spelling; tone marks ignored)."""
    padded = " " + " ".join(normalize(heard, True)) + " "
    return sum(
        any(" " + " ".join(normalize(alt, True)) + " " in padded for alt in group) for group in keywords
    )


def parse_engine(spec: str) -> tuple[str, str | None, bool]:
    """"naijavox@pcm+hints" → ("naijavox", "pcm", True)."""
    hints = spec.endswith("+hints")
    base = spec[: -len("+hints")] if hints else spec
    name, _, option = base.partition("@")
    return name, option or None, hints


def free_gpu() -> None:
    gc.collect()
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except ImportError:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("recordings")
    parser.add_argument("--engines", default="omnilingual", help="comma-separated: omnilingual, naijavox")
    parser.add_argument("--langs", default=",".join(LANGS))
    parser.add_argument("--pidgin", action="store_true", help="treat en/ recordings as Pidgin (pcm_Latn / <|pcm|>) instead of English")
    parser.add_argument("--translate", action="store_true", help="also translate each transcript to English with MADLAD")
    parser.add_argument("--csv", default=None)
    parser.add_argument("--hints-file", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "hints.txt"))
    parser.add_argument("--limit", type=int, default=0, help="at most this many clips per language (random)")
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    from voicebox.audio import decode_any
    from voicebox.config import load_settings
    from voicebox.engines import load_asr, load_mt, pick_device

    env = dict(os.environ)
    if args.pidgin:
        env["OMNI_LANG_EN"] = "pcm_Latn"
        env["NAIJAVOX_LANG_EN"] = "pcm"
    settings = load_settings(env, require_key=False)
    device = pick_device(settings.device)

    clips = find_clips(args.recordings, {l.strip() for l in args.langs.split(",")})
    if not clips:
        sys.exit(f"No recordings with transcripts under {args.recordings} (see PHRASES.md)")
    if args.limit:
        import random

        rng = random.Random(args.seed)
        by_lang: dict[str, list[Clip]] = {}
        for clip in clips:
            by_lang.setdefault(clip.lang, []).append(clip)
        clips = [c for group in by_lang.values() for c in sorted(rng.sample(group, min(args.limit, len(group))), key=lambda c: c.name)]
    hints: list[str] = []
    if os.path.exists(args.hints_file):
        with open(args.hints_file, encoding="utf-8") as f:
            hints = [w.strip() for w in f.read().split(",") if w.strip()]
    audio = {clip.audio_path: decode_any(clip.audio_path) for clip in clips}
    print(f"{len(clips)} recordings, {sum(len(a) for a in audio.values()) / 16000 / 60:.1f} minutes")

    rows = []
    # One load per model: "naijavox" and "naijavox+hints" share it.
    loads: dict[tuple[str, str | None], list[str]] = {}
    for spec in [e.strip() for e in args.engines.split(",") if e.strip()]:
        name, option, _ = parse_engine(spec)
        loads.setdefault((name, option), []).append(spec)
    for (engine_name, option), specs in loads.items():
        engine_env = dict(env)
        if engine_name == "omnilingual" and option:
            engine_env["OMNI_MODEL"] = option
        if engine_name == "naijavox" and option:
            engine_env["NAIJAVOX_LANG_EN"] = option
        engine_settings = load_settings(engine_env, require_key=False)
        print(f"\n== {engine_name}{'@' + option if option else ''}: loading on {device}", flush=True)
        started = time.monotonic()
        engine = load_asr(engine_settings, engine_name, device)
        print(f"   loaded in {time.monotonic() - started:.0f} s", flush=True)
        for spec in specs:
            with_hints = parse_engine(spec)[2]
            for clip in clips:
                samples = audio[clip.audio_path][: int(40 * 16000)]
                started = time.monotonic()
                heard = engine.transcribe(samples, 16000, clip.lang, hints if with_hints else ())
                took = time.monotonic() - started
                ref, hyp = normalize(clip.reference), normalize(heard)
                ref_nd, hyp_nd = normalize(clip.reference, True), normalize(heard, True)
                ref_chars, hyp_chars = " ".join(ref), " ".join(hyp)
                rows.append(
                    {
                        "engine": spec,
                        "lang": clip.lang,
                        "clip": clip.name,
                        "seconds": round(len(samples) / 16000, 1),
                        "latency_s": round(took, 2),
                        "ref_words": len(ref),
                        "word_errors": edit_distance(ref, hyp),
                        "word_errors_nd": edit_distance(ref_nd, hyp_nd),
                        "ref_chars": len(ref_chars),
                        "char_errors": edit_distance(list(ref_chars), list(hyp_chars)),
                        "reference": clip.reference,
                        "heard": heard,
                        "english_ref": clip.english or "",
                        "english_heard": "",
                        "keywords": len(clip.keywords or []),
                        "keywords_found": keywords_found(clip.keywords, heard) if clip.keywords else 0,
                        "en_keywords": 0,
                        "en_keywords_found": 0,
                    }
                )
                print(f"  {spec} {clip.lang}/{clip.name}: {took:.1f} s  heard: {heard[:100]}", flush=True)
        del engine
        free_gpu()

    by_key = {(clip.lang, clip.name): clip for clip in clips}
    mt_alone: dict[str, list[int]] = {}
    if args.translate:
        print(f"\n== madlad: loading on {device}", flush=True)
        mt = load_mt(settings, device)
        for row in rows:
            if row["lang"] != "en" and row["heard"]:
                row["english_heard"] = mt.translate([row["heard"]], row["lang"], "en")[0]
            clip = by_key[(row["lang"], row["clip"])]
            if row["lang"] != "en" and clip.en_keywords:
                row["en_keywords"] = len(clip.en_keywords)
                row["en_keywords_found"] = keywords_found(clip.en_keywords, row["english_heard"])
        # The translator alone: the English of what was really said.
        for clip in clips:
            if clip.lang != "en" and clip.en_keywords:
                english = mt.translate([clip.reference], clip.lang, "en")[0]
                found = keywords_found(clip.en_keywords, english)
                totals = mt_alone.setdefault(clip.lang, [0, 0])
                totals[0] += found
                totals[1] += len(clip.en_keywords)
                if found < len(clip.en_keywords):
                    print(f"  MT alone {clip.lang}/{clip.name}: {clip.reference} → {english}")
        del mt
        free_gpu()

    print("\nengine                         lang  clips   WER   WER-nd   CER     kw   median s")
    groups: dict[tuple[str, str], list[dict]] = {}
    for row in rows:
        groups.setdefault((row["engine"], row["lang"]), []).append(row)
    for (engine_name, lang), group in sorted(groups.items()):
        words = sum(r["ref_words"] for r in group) or 1
        chars = sum(r["ref_chars"] for r in group) or 1
        latencies = sorted(r["latency_s"] for r in group)
        kw_total = sum(r["keywords"] for r in group)
        kw = f"{100 * sum(r['keywords_found'] for r in group) / kw_total:5.1f}%" if kw_total else "     -"
        print(
            f"{engine_name:<30} {lang:<4} {len(group):>5}  "
            f"{100 * sum(r['word_errors'] for r in group) / words:5.1f}%  "
            f"{100 * sum(r['word_errors_nd'] for r in group) / words:5.1f}%  "
            f"{100 * sum(r['char_errors'] for r in group) / chars:5.1f}%  "
            f"{kw}  {latencies[len(latencies) // 2]:6.1f}"
        )
    if args.translate:
        print("\nMeaning check (listener → English), where a shop word was lost:")
        for row in rows:
            if row["english_heard"] and row["en_keywords_found"] < row["en_keywords"]:
                print(f"  {row['engine']} {row['lang']}/{row['clip']}: {row['english_heard']}")
                if row["english_ref"]:
                    print(f"  {'':>{len(row['engine'])}} speaker meant: {row['english_ref']}")
        if mt_alone:
            print("\nShop words that reach the English:")
            for lang, (found, total) in sorted(mt_alone.items()):
                print(f"  {lang}: translator alone {100 * found / total:5.1f}%", end="")
                for (engine_name, group_lang), group in sorted(groups.items()):
                    if group_lang == lang:
                        got = sum(r["en_keywords_found"] for r in group)
                        want = sum(r["en_keywords"] for r in group) or 1
                        print(f" | {engine_name} {100 * got / want:5.1f}%", end="")
                print()

    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        print(f"\nPer-clip results: {args.csv}")


if __name__ == "__main__":
    main()
