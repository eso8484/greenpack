"""Turn public test sets into the recordings/ layout evaluate.py reads.

  FLEURS (Google, CC BY 4.0) — read speech in Hausa, Yorùbá and Igbo:
    https://huggingface.co/datasets/google/fleurs
    data/<ha_ng|yo_ng|ig_ng>/audio/test.tar.gz and data/<…>/test.tsv,
    saved as <code>-test.tar.gz and <code>-test.tsv
  Nigerian English (Google, OpenSLR 70, CC BY-SA 4.0):
    https://www.openslr.org/70/  en_ng_female.zip, en_ng_male.zip

These are people reading sentences, not shoppers: they show how well each
listener knows the language and the accent. make_domain_set.py covers the
shop's own words. Keep the data on the GPU box and delete it when done.

  python eval/prepare_public.py --fleurs DIR --openslr DIR --out DIR --per-lang 150
"""

from __future__ import annotations

import argparse
import csv
import os
import random
import shutil
import sys
import tarfile
import zipfile

FLEURS = {"ha": "ha_ng", "yo": "yo_ng", "ig": "ig_ng"}


def write_clip(out_dir: str, stem: str, audio: bytes, text: str) -> None:
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, stem + ".wav"), "wb") as f:
        f.write(audio)
    with open(os.path.join(out_dir, stem + ".txt"), "w", encoding="utf-8") as f:
        f.write(text.strip() + "\n")


def fleurs(src: str, out: str, per_lang: int, rng: random.Random) -> None:
    csv.field_size_limit(sys.maxsize)
    for lang, code in FLEURS.items():
        tsv, tgz = (os.path.join(src, f"{code}-test.{ext}") for ext in ("tsv", "tar.gz"))
        if not (os.path.exists(tsv) and os.path.exists(tgz)):
            print(f"skip {lang}: no {code}-test.tsv / .tar.gz in {src}")
            continue
        texts: dict[str, str] = {}
        with open(tsv, encoding="utf-8") as f:
            for parts in csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
                # id, file name, raw transcription, normalised transcription, …
                if len(parts) >= 3 and parts[1].endswith(".wav"):
                    texts.setdefault(parts[1], parts[2])
        chosen = set(rng.sample(sorted(texts), min(per_lang, len(texts))))
        done = 0
        with tarfile.open(tgz, "r:gz") as tar:
            for member in tar:
                name = os.path.basename(member.name)
                if member.isfile() and name in chosen:
                    data = tar.extractfile(member).read()
                    write_clip(os.path.join(out, lang), "fleurs-" + name[:-4], data, texts[name])
                    done += 1
        print(f"{lang}: {done} FLEURS clips")


def nigerian_english(src: str, out: str, per_lang: int, rng: random.Random) -> None:
    zips = [os.path.join(src, z) for z in ("en_ng_female.zip", "en_ng_male.zip") if os.path.exists(os.path.join(src, z))]
    if not zips:
        print(f"skip en: no en_ng_*.zip in {src}")
        return
    done = 0
    for path in zips:
        with zipfile.ZipFile(path) as z:
            index = next((n for n in z.namelist() if n.endswith("line_index.tsv")), None)
            if index is None:
                print(f"skip {path}: no line_index.tsv")
                continue
            texts = {}
            for line in z.read(index).decode("utf-8").splitlines():
                if "\t" in line:
                    stem, text = line.split("\t", 1)
                    texts[stem.strip()] = text.strip()
            wavs = {os.path.basename(n)[:-4]: n for n in z.namelist() if n.endswith(".wav")}
            stems = sorted(set(texts) & set(wavs))
            for stem in rng.sample(stems, min(per_lang // len(zips), len(stems))):
                write_clip(os.path.join(out, "en"), "ng-" + stem, z.read(wavs[stem]), texts[stem])
                done += 1
    print(f"en: {done} Nigerian English clips")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--fleurs", help="folder with <code>-test.tsv and <code>-test.tar.gz")
    parser.add_argument("--openslr", help="folder with en_ng_female.zip and en_ng_male.zip")
    parser.add_argument("--out", required=True)
    parser.add_argument("--per-lang", type=int, default=150)
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    if os.path.isdir(args.out):
        shutil.rmtree(args.out)
    rng = random.Random(args.seed)
    if args.fleurs:
        fleurs(args.fleurs, args.out, args.per_lang, rng)
    if args.openslr:
        nigerian_english(args.openslr, args.out, args.per_lang, rng)


if __name__ == "__main__":
    main()
