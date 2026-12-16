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

It loads one listener at a time and frees it before the next, so it can run
beside the server on a 24 GB GPU; on a smaller one, stop the server first
(docker compose stop voice).

WER is reported twice: as written, and with tone marks and other diacritics
removed ("nd"), because Yorùbá and Igbo spelling varies more than the meaning
does. With --translate, the listener's text is translated to English with
MADLAD and printed beside the speaker's own English (if given), which is the
question that matters for the shop: did the meaning survive?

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
            clips.append(Clip(lang, stem, os.path.join(folder, entry), reference, english))
    return clips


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
    audio = {clip.audio_path: decode_any(clip.audio_path) for clip in clips}
    print(f"{len(clips)} recordings, {sum(len(a) for a in audio.values()) / 16000 / 60:.1f} minutes")

    rows = []
    for engine_name in [e.strip() for e in args.engines.split(",") if e.strip()]:
        print(f"\n== {engine_name}: loading on {device}")
        engine = load_asr(settings, engine_name, device)
        for clip in clips:
            samples = audio[clip.audio_path][: int(40 * 16000)]
            started = time.monotonic()
            heard = engine.transcribe(samples, 16000, clip.lang)
            took = time.monotonic() - started
            ref, hyp = normalize(clip.reference), normalize(heard)
            ref_nd, hyp_nd = normalize(clip.reference, True), normalize(heard, True)
            ref_chars, hyp_chars = " ".join(ref), " ".join(hyp)
            rows.append(
                {
                    "engine": engine.name,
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
                }
            )
            print(f"  {clip.lang}/{clip.name}: {took:.1f} s  heard: {heard[:100]}")
        del engine
        free_gpu()

    if args.translate:
        print(f"\n== madlad: loading on {device}")
        mt = load_mt(settings, device)
        for row in rows:
            if row["lang"] != "en" and row["heard"]:
                row["english_heard"] = mt.translate([row["heard"]], row["lang"], "en")[0]
        del mt
        free_gpu()

    print("\nengine                         lang  clips   WER   WER-nd   CER   median s")
    groups: dict[tuple[str, str], list[dict]] = {}
    for row in rows:
        groups.setdefault((row["engine"], row["lang"]), []).append(row)
    for (engine_name, lang), group in sorted(groups.items()):
        words = sum(r["ref_words"] for r in group) or 1
        chars = sum(r["ref_chars"] for r in group) or 1
        latencies = sorted(r["latency_s"] for r in group)
        print(
            f"{engine_name:<30} {lang:<4} {len(group):>5}  "
            f"{100 * sum(r['word_errors'] for r in group) / words:5.1f}%  "
            f"{100 * sum(r['word_errors_nd'] for r in group) / words:5.1f}%  "
            f"{100 * sum(r['char_errors'] for r in group) / chars:5.1f}%  "
            f"{latencies[len(latencies) // 2]:6.1f}"
        )
    if args.translate:
        print("\nMeaning check (listener → English):")
        for row in rows:
            if row["english_heard"]:
                print(f"  {row['engine']} {row['lang']}/{row['clip']}: {row['english_heard']}")
                if row["english_ref"]:
                    print(f"  {'':>{len(row['engine'])}} speaker meant: {row['english_ref']}")

    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)
        print(f"\nPer-clip results: {args.csv}")


if __name__ == "__main__":
    main()
