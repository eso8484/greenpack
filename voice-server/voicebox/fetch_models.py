"""Download what the configured engines need into MODELS_DIR, once.

  docker compose run --rm -e HF_HUB_OFFLINE=0 voice python -m voicebox.fetch_models [--all]

(setup.sh runs it.) --all also fetches the second listener, NaijaVox, so the
evaluation can compare the two.

Everything is pinned:
  * Hugging Face models by commit, and only their safetensors weights;
  * the WavTokenizer checkpoint by commit, size and SHA-256. It is the one
    PyTorch pickle involved: it is opened with torch.load(weights_only=True)
    (which refuses anything but tensors), its decoder weights are re-saved as
    safetensors, and the checkpoint is deleted. The server never loads a pickle;
  * the WavTokenizer config and YarnGPT2's speaker files by commit and git blob hash;
  * Omnilingual ASR by the model card shipped in the pinned omnilingual-asr
    package; fairseq2 downloads it from Meta into FAIRSEQ2_CACHE_DIR.

Sizes, roughly: Omnilingual LLM 1B ~7 GB, MADLAD-400 3B 11.8 GB (fp32 on disk,
half that in GPU memory), YarnGPT2 0.7 GB, WavTokenizer 1.8 GB (kept: ~0.3 GB),
NaijaVox 3.1 GB.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import shutil
import sys
import tempfile
import time
import urllib.request

from .config import load_settings
from .engines import MADLAD_DIR, NAIJAVOX_DIR, SPEAKERS_DIR, WAVTOKENIZER_DIR, YARNGPT_DIR

log = logging.getLogger("voicebox.fetch")

HF_MODELS = {
    "madlad": (
        "google/madlad400-3b-mt",
        "fa184c675da0b5c9e1c8694fccd4e12e2d422094",
        MADLAD_DIR,
        [
            "config.json", "generation_config.json", "model.safetensors", "special_tokens_map.json",
            "spiece.model", "tokenizer.json", "tokenizer_config.json", "added_tokens.json",
        ],
    ),
    "naijavox": (
        "Axiveri/NaijaVox-2.0",
        "22b94de94e59419cc9d6e25e6eaeceb1f1c42d00",
        NAIJAVOX_DIR,
        [
            "config.json", "generation_config.json", "model.safetensors", "preprocessor_config.json",
            "processor_config.json", "tokenizer.json", "tokenizer_config.json",
        ],
    ),
    "yarngpt": (
        "saheedniyi/YarnGPT2",
        "bf654c72c1abaaa1aae4f1809be7c21708f4effe",
        YARNGPT_DIR,
        [
            "config.json", "generation_config.json", "model.safetensors", "added_tokens.json", "merges.txt",
            "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json", "vocab.json",
        ],
    ),
}

WAVTOKENIZER_CKPT = {
    "repo": "novateur/WavTokenizer-large-speech-75token",
    "revision": "1cc9faee31025548fbae6ffe11115d7207093638",
    "filename": "wavtokenizer_large_speech_320_24k.ckpt",
    "size": 1754880958,
    "sha256": "7450020c154f6aba033cb8651466cb79cb1b1cdd10ea64eaba68e7871cabcc5a",
}
WAVTOKENIZER_CONFIG = {
    "repo": "novateur/WavTokenizer-medium-speech-75token",
    "revision": "8858552e69270816d6aeb37bfcf3b770769d4899",
    "filename": "wavtokenizer_mediumdata_frame75_3s_nq1_code4096_dim512_kmeans200_attn.yaml",
    "git_blob": "50303443289262a371d3e5f6fc08602f5090bb6a",
}

SPEAKERS_REPO = "saheedniyi02/yarngpt"
SPEAKERS_COMMIT = "8bb0eb27d307f4b5903149e24ecc1bd3caa4af2d"
# path → git blob hash at SPEAKERS_COMMIT. (hausa_female1 and hausa_female2 are
# the same file there.)
SPEAKER_FILES = {
    "default_speakers/azeez.json": "432814abc8a6e0b471debb29b76e52f556bd6ef1",
    "default_speakers/chinenye.json": "2334658ad2ffcb2cc7c56a66e91f13eaff880499",
    "default_speakers/emma.json": "5c485d1e0c95e4d73dd559d02f1020438193d395",
    "default_speakers/idera.json": "924c435f043c04d3e884c00a952d659d4c15a460",
    "default_speakers/joke.json": "89dcf66d530af163f1ef7e4751e787507d6860af",
    "default_speakers/jude.json": "7a43ebfb2eed193e8dc9fbea4c27c4f5b8dd926e",
    "default_speakers/onye.json": "66983f78567fa433737cd2d8b5355e8b1f6463fc",
    "default_speakers/osagie.json": "e9b7673b90766bdc6fbed5aca83ffa69560abc97",
    "default_speakers/regina.json": "a5cc7c2313abcbaac29ad5b947bd849582e5e290",
    "default_speakers/remi.json": "e21bd06d68e48da5fffb75025aa574d1e15f3668",
    "default_speakers/saheed.json": "97c773f57aaa4e53f804a2e80d2c2c55ec250f7e",
    "default_speakers/tayo.json": "728650b00819ffb580fa7b73723903b92191e3c0",
    "default_speakers/umar.json": "1c26643ec1bd8472ca6f2c5c267913b6ec5a8285",
    "default_speakers/zainab.json": "87a9082ca473de4e30cdbe7f706533c95bf46f18",
    "default_speakers_local/hausa_female1.json": "f1368b36efeb82e312d631df1860e705a7be65f1",
    "default_speakers_local/hausa_female2.json": "f1368b36efeb82e312d631df1860e705a7be65f1",
    "default_speakers_local/hausa_male1.json": "2572694c3461e6c701279e8934c5790971b0e21b",
    "default_speakers_local/hausa_male2.json": "528de0320c09d989b755e64c68177ff40479a323",
    "default_speakers_local/igbo_female1.json": "b002e3b393274f0bae07f454d8ef6418815ad19e",
    "default_speakers_local/igbo_female2.json": "0bf81ec7df75717a19a00db8c80b3050d554f614",
    "default_speakers_local/igbo_male2.json": "82faca756790418111be34b8832571003507c1bf",
    "default_speakers_local/yoruba_female1.json": "4b7dfafddc2c63c4550e8361dc832724728aa2eb",
    "default_speakers_local/yoruba_female2.json": "9bad185dee743e90c46ed74729cd18ca7dd76cc7",
    "default_speakers_local/yoruba_male1.json": "e576765a14f4b2187512dacf4bad9b8d27768e2f",
    "default_speakers_local/yoruba_male2.json": "0b5a0cd5bd9de7d9d97da38c4910f6f2ae7fb2ed",
    "default_speakers_local/yoruba_male3.json": "ca7dd44e07ce2e994df78ac2be6daec8f7d001cb",
}

DECODER_PREFIXES = ("backbone.", "head.", "feature_extractor.")


def git_blob_sha1(data: bytes) -> str:
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(8 * 1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def fetch_hf(models_dir: str, key: str) -> None:
    from huggingface_hub import snapshot_download

    repo, revision, sub, files = HF_MODELS[key]
    target = os.path.join(models_dir, sub)
    log.info("%s @ %s → %s", repo, revision[:10], target)
    snapshot_download(repo_id=repo, revision=revision, allow_patterns=files, local_dir=target)
    missing = [f for f in files if not os.path.exists(os.path.join(target, f)) and f != "added_tokens.json"]
    if missing:
        raise RuntimeError(f"{repo}: missing after download: {', '.join(missing)}")


def fetch_wavtokenizer(models_dir: str) -> None:
    from huggingface_hub import hf_hub_download

    target = os.path.join(models_dir, WAVTOKENIZER_DIR)
    os.makedirs(target, exist_ok=True)
    weights_path = os.path.join(target, "wavtokenizer_decoder.safetensors")

    config = hf_hub_download(
        repo_id=WAVTOKENIZER_CONFIG["repo"],
        revision=WAVTOKENIZER_CONFIG["revision"],
        filename=WAVTOKENIZER_CONFIG["filename"],
        local_dir=target,
    )
    with open(config, "rb") as f:
        if git_blob_sha1(f.read()) != WAVTOKENIZER_CONFIG["git_blob"]:
            raise RuntimeError("WavTokenizer config does not match its pinned hash")

    if os.path.exists(weights_path):
        log.info("WavTokenizer decoder already converted: %s", weights_path)
        return

    import torch
    from safetensors.torch import save_file

    with tempfile.TemporaryDirectory(dir=models_dir) as tmp:
        log.info("WavTokenizer checkpoint (1.75 GB) → %s", tmp)
        ckpt = hf_hub_download(
            repo_id=WAVTOKENIZER_CKPT["repo"],
            revision=WAVTOKENIZER_CKPT["revision"],
            filename=WAVTOKENIZER_CKPT["filename"],
            local_dir=tmp,
        )
        size = os.path.getsize(ckpt)
        digest = sha256_file(ckpt)
        if size != WAVTOKENIZER_CKPT["size"] or digest != WAVTOKENIZER_CKPT["sha256"]:
            raise RuntimeError(f"WavTokenizer checkpoint does not match its pin (size {size}, sha256 {digest})")
        # Tensors only: weights_only=True refuses any other object in the pickle.
        raw = torch.load(ckpt, map_location="cpu", weights_only=True)["state_dict"]
        state = {k: v.detach().contiguous().clone() for k, v in raw.items() if k.startswith(DECODER_PREFIXES)}
        del raw
        save_file(state, weights_path)

    # Prove it loads the way the server loads it (strict: every key must match).
    from .engines.yarngpt import load_wavtokenizer

    load_wavtokenizer(target, "cpu")
    log.info("WavTokenizer decoder saved: %s (%.0f MB)", weights_path, os.path.getsize(weights_path) / 1e6)


def fetch_speakers(models_dir: str) -> None:
    target = os.path.join(models_dir, SPEAKERS_DIR)
    for path, blob in SPEAKER_FILES.items():
        out = os.path.join(target, path)
        if os.path.exists(out):
            with open(out, "rb") as f:
                if git_blob_sha1(f.read()) == blob:
                    continue
        url = f"https://raw.githubusercontent.com/{SPEAKERS_REPO}/{SPEAKERS_COMMIT}/{path}"
        with urllib.request.urlopen(url, timeout=60) as res:
            data = res.read(2_000_000)
        if git_blob_sha1(data) != blob:
            raise RuntimeError(f"{path} does not match its pinned hash")
        json.loads(data)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with open(out, "wb") as f:
            f.write(data)
    log.info("YarnGPT speakers: %d files in %s", len(SPEAKER_FILES), target)


def fetch_omnilingual(model_card: str, device: str) -> None:
    import torch

    from .engines.omnilingual import OmnilingualASR

    log.info("Omnilingual ASR %s (fairseq2 downloads it into %s)", model_card, os.environ.get("FAIRSEQ2_CACHE_DIR", "~/.cache"))
    # Loaded the way the server loads it, so a checkpoint bigger than the
    # machine's RAM (the 7B, 31 GB) loads here too instead of failing to map.
    asr = OmnilingualASR(model_card, device, "eng_Latn")
    del asr
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--all", action="store_true", help="also fetch the listener that isn't configured (for the evaluation)")
    args = parser.parse_args()

    settings = load_settings(require_key=False)
    os.makedirs(settings.models_dir, exist_ok=True)
    started = time.monotonic()

    listeners = set(settings.asr_by_language.values()) | ({"omnilingual", "naijavox"} if args.all else set())
    if settings.tts_engine == "yarngpt":
        fetch_hf(settings.models_dir, "yarngpt")
        fetch_wavtokenizer(settings.models_dir)
        fetch_speakers(settings.models_dir)
    if settings.mt_engine == "madlad":
        fetch_hf(settings.models_dir, "madlad")
    if "naijavox" in listeners:
        fetch_hf(settings.models_dir, "naijavox")
    if "omnilingual" in listeners:
        from .engines import pick_device

        fetch_omnilingual(settings.omni_model, pick_device(settings.device))

    total, used, free = shutil.disk_usage(settings.models_dir)
    log.info("done in %.0f min; disk: %.0f GB free of %.0f GB", (time.monotonic() - started) / 60, free / 1e9, total / 1e9)


if __name__ == "__main__":
    try:
        main()
    except Exception as err:  # noqa: BLE001 — one clear line for the operator
        logging.getLogger("voicebox.fetch").error("%s", err)
        sys.exit(1)
