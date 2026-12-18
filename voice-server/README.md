# Green Pack Delight voice server

This is a self-hosted stand-in for [Spitch](https://spitch.app). It runs on a
single NVIDIA GPU and uses open models:
- it listens to a shopper in English, Pidgin, Hausa, Yorùbá or Igbo;
- it translates to and from English for the shopping assistant;
- it reads the assistant's reply back in the shopper's language.

It answers the same calls the store already makes to Spitch
(`src/lib/ai/speech.ts`), in the same shapes. To switch the store over, change three
environment variables in Vercel; nothing in the store's code changes.

**Status (2026-12-18): live for shoppers.** It runs on an NVIDIA RTX A6000
rented through NVIDIA Brev, and the store has used it since 2026-12-18 (a
spoken Hausa question, the assistant's answer, and that answer read back in
Hausa all worked on the live site). What has been tested:
- the HTTP contract: 55 tests in `tests/` (2 of them need ffmpeg);
- the store's own voice routes, against stand-in engines;
- the real models, with the self-test on the A6000;
- how accurately it listens and translates, on public recordings of real
  speech and on shop phrases (2026-12-18; see
  [How accurate it is](#how-accurate-it-is)).

No native speaker has judged it yet. Replies translated out of English are
the weakest part: "Good evening" became the Yorùbá for "eleventh day". In the
self-test (the server reads a sentence out, then listens to its own audio),
English comes back garbled although the same listener gets real Nigerian
English 97% right, so YarnGPT2's English voice is at fault. Yorùbá comes back
garbled too, and there both the voice and the listener are weak. Have native speakers record [`eval/PHRASES.md`](eval/PHRASES.md) (see
[Evaluating with real voices](#evaluating-with-real-voices)).

## The models

| Job | Model | Licence | GPU memory |
|---|---|---|---|
| Listen: Hausa, Yorùbá, Igbo | [Omnilingual ASR](https://github.com/facebookresearch/omnilingual-asr) `omniASR_LLM_7B_v2` (Meta, 1,600+ languages; a 31 GB download). The default in the code is still `omniASR_LLM_1B_v2` (~6 GB), which fits a 24 GB card | Apache-2.0 | ~16 GB |
| Listen: English and Pidgin | [NaijaVox 2.0](https://huggingface.co/Axiveri/NaijaVox-2.0) (Whisper large-v3 tuned on Nigerian speech), with the shop's food names as a prompt | Apache-2.0 | ~4 GB |
| Translate | [MADLAD-400 3B](https://huggingface.co/google/madlad400-3b-mt) (Google, 400+ languages) | Apache-2.0 | ~6 GB |
| Speak | [YarnGPT2](https://huggingface.co/saheedniyi/YarnGPT2) + the [WavTokenizer](https://github.com/jishengpeng/WavTokenizer) decoder | Apache-2.0 / MIT | ~2 GB |

These were left out because their licences forbid commercial use or limit it:
- MMS ASR and MMS TTS, NLLB-200, OmniVoice and YarnGPT-local (non-commercial);
- XTTS and Afro-TTS (Coqui's licence);
- N-ATLaS (at most 1,000 active users a month without a separate licence).

**One licence to settle before shoppers hear it.** YarnGPT2 copies the voice
of a short example recording (a "speaker prompt"). The example prompts come
from the author's [GitHub repository](https://github.com/saheedniyi02/yarngpt),
which has no licence file. The model itself is Apache-2.0. So `fetch_models.py`
downloads the prompts on the GPU box and does not copy them into this
repository. Before going live, do one of these:
- ask the author for permission to use them commercially;
- record your own speaker (that needs the WavTokenizer encoder, which isn't built yet).

Everything is pinned to an exact version. Hugging Face models are pinned by commit.
The one PyTorch checkpoint (WavTokenizer) is pinned by commit and SHA-256 and
opened with `torch.load(weights_only=True)`. Its decoder is then re-saved as
safetensors, so the server itself never loads a pickle.

## What you need

- A Linux machine with an NVIDIA GPU with at least 16 GB of memory and
  bfloat16 support. The three models use about 12 GB together (measured on an
  L4 and an A6000). A T4 won't do: it has no bfloat16, which MADLAD needs.
  Install its driver, Docker with Compose v2, and the
  [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html).
  Brev's GPU instances come with all of these.
- About 60 GB of disk: the models take about 25 GB, the image about 10 GB.
- A way for Vercel to reach the machine over HTTPS:
  - **a reverse SSH tunnel to a small server that already serves HTTPS**
    (what the store uses; see [On NVIDIA Brev](#on-nvidia-brev)). The GPU
    machine needs no open ports: it dials out and keeps the tunnel open;
  - **not a Brev secure link.** It works from a home connection, but it sits
    behind Cloudflare, which answers requests from cloud servers such as
    Vercel's with a browser check ("Just a moment...", 403). The store's calls
    never arrive. It is still handy for testing from your own computer;
  - **or** a public IP with ports 80 and 443 open, served by Caddy with a
    free certificate. `<your-ip-with-dashes>.sslip.io` gives you a name for the
    IP without setting up any DNS. Some clouds block these ports outside the
    machine: Massed Compute's did, so Let's Encrypt could never reach Caddy;
  - **or** a Cloudflare quick tunnel, which works anywhere but gets a new
    address every time it restarts. It's fine for trying the server, not for shoppers.

**Cost.** On Brev in December 2026, an RTX A6000 from Massed Compute cost $0.61
an hour (about $14.60 a day, always on). An L4 cost $0.85–1.50, and an A4000
from Hyperstack $0.18 (enough memory, speed unmeasured; it failed to start
twice). Spitch, capped at the store's 150 voice calls a day, costs at most
about $2–3 a day. A GPU therefore saves money only at high volume, or while
there is credit to spend. Instances from Massed Compute and Hyperstack can't be
stopped, only deleted, and deleting loses the disk with the models on it. Brev
may delete instances once the credit runs out.

## Setting it up

On the GPU box:

```bash
git clone https://github.com/eso8484/greenpack.git   # or copy just voice-server/ across
cd greenpack/voice-server
./setup.sh --domain 203-0-113-7.sslip.io    # your IP with dashes; or: ./setup.sh --tunnel
```

`setup.sh` does the following:
1. Writes `.env` with a new random key (`VOICE_API_KEY`). Only your user can read the file.
2. Builds the image. The first build downloads PyTorch and CUDA libraries, several GB.
3. Fetches the models into `./models`, about 25 GB. Add `--all-models` to also fetch NaijaVox for the evaluation.
4. Starts the server, plus Caddy or the tunnel.
5. Runs the self-test. In each language it translates an English shopping
   sentence, reads it out, listens to that audio and translates it back, and it
   times every step. The audio goes to `selftest-out/` so a person can listen to it.

Run the self-test again at any time, from this folder (it reads the key from `.env`):

```bash
python3 -m voicebox.selftest --url https://203-0-113-7.sslip.io
```

### On NVIDIA Brev

1. Run `./setup.sh` with no `--domain` or `--tunnel`.
2. In `.env`, set `VOICE_BIND` to the machine's mesh address, from the `wt0`
   line of `ip -4 -brief addr`. Brev's link reaches the machine over that mesh,
   not over 127.0.0.1.
3. Install the boot service described at the top of `brev-start.sh`. At every
   boot it waits for the mesh, writes its address into `.env`, and starts the server.
4. Give the store a way in: a reverse SSH tunnel to a server that already has
   Caddy and a certificate (ours is the one that serves the shopping
   assistant's model). `brev-tunnel.sh` explains the three parts: a key on this
   machine (`~/.ssh/voice_tunnel`), a tunnel-only account on the proxy whose
   key may open one port and nothing else, and a Caddy site such as
   `voice.<proxy-ip-with-dashes>.sslip.io` that forwards to that port. Set
   `VOICE_TUNNEL` in `.env` and install the service described at the top of
   the script. The server's own key still guards every call except `/health`.
5. Lock the NVIDIA driver and install the watchdog. On 2026-12-17 a package
   update replaced the driver on the running machine and the server could not
   start again until the driver was reloaded (no reboot was needed). Hold the
   driver packages with
   `sudo apt-mark hold $(dpkg-query -W -f='${Package}\n' | grep -E '^(libnvidia-.*-595|nvidia-.*-595|linux-modules-nvidia-595)')`
   (change 595 to the installed branch), and install the timer described at
   the top of `brev-watchdog.sh`. Every five minutes it checks the container
   and, if it has stopped, reloads the driver when needed, refreshes Docker's
   list of GPU files and recreates the container.

A Brev secure link (Access, then HTTP Ports, port 8000, "Disable
authentication") is useful for testing from your own computer, but not for the
store (see above). Cloudflare also refuses Python's default `Python-urllib`
agent with error 1010, so the self-test sends its own agent name.

**How long a call takes.** The store gives each call `SPITCH_TIMEOUT_MS`, which
is 25 seconds unless set. Measured on the A6000, behind its 2016 Xeon CPU:
- listening: 2–4 s;
- translating: 1–3 s, or 7 s for 500 characters;
- speaking: about 0.06 s per character. That is 8–12 s for a 150–200-character
  reply, and 31–33 s for a 500-character one.

The assistant's longest spoken reply is about 580 characters, and translation
makes it longer. So **set `SPITCH_TIMEOUT_MS=50000` in Vercel** when the store
uses this server.

Speaking is one model step per audio token, about 75 per second of speech.
Each step is about a thousand small GPU jobs, and launching them one by one
from Python took 50–60 ms a token, because the CPU couldn't keep up.
`GraphDecoder` (in `engines/yarngpt.py`) records the whole step once as a CUDA
graph and replays it, at 12 ms a token. It gives exactly the same tokens as
transformers' `generate`. Sentences are spoken one at a time: batching them cut
Yorùbá sentences short.

**Two shoppers at once.** Each model has its own queue, so one shopper's
transcription doesn't wait for another's spoken reply. But the models share
one GPU and an old CPU: on the live site, a translation that takes 2 seconds
alone took 23 while someone else's long reply was being spoken. Both still
finished inside the 50 seconds.

## Switching the store to it

1. In Vercel (Settings → Environment Variables, Production), set:
   - `SPITCH_BASE_URL` to the server's `https://` address;
   - `SPITCH_API_KEY` to the `VOICE_API_KEY` from `.env`;
   - `SPITCH_TIMEOUT_MS` to `50000` (see "How long a call takes" above).
2. Redeploy. An environment change only reaches new deployments.
3. The privacy page follows by itself. It names Spitch only while
   `SPITCH_BASE_URL` is Spitch's (`speechService()` in the store). Otherwise it
   says recordings go to our own server, rented in the United States from
   Massed Compute through NVIDIA Brev, passing through another of our servers
   (at Amazon Web Services) that only forwards them. If either server moves to
   another provider or country, change that sentence in
   `src/app/privacy/page.tsx`.

To switch back, restore Spitch's values, or remove `SPITCH_API_KEY` to hide
voice altogether, and redeploy.

**When the box is off, hide voice.** A stopped server makes the store say "We
couldn't hear that just now", and the microphone stays visible. If the GPU will
be off for a while (for example, to save credit), remove `SPITCH_API_KEY` in
Vercel so the microphone disappears.

## How accurate it is

Measured on the A6000 on 2026-12-18 (`eval/`), before choosing what listens to
which language. Word error rate on public recordings of real people reading
sentences (120 a language: [FLEURS](https://huggingface.co/datasets/google/fleurs)
for Hausa, Yorùbá and Igbo, [OpenSLR 70](https://www.openslr.org/70/) for
Nigerian English; in brackets, ignoring tone marks):

| Listener | English | Hausa | Igbo | Yorùbá |
|---|---|---|---|---|
| Omnilingual 1B (used until 2026-12-18) | 11.6% | 21.8% | 35.9% (30.2%) | 49.3% (18.3%) |
| Omnilingual 7B | 8.9% | **19.7%** | **31.5%** (26.3%) | **45.6%** (17.3%) |
| NaijaVox | **2.8%** | 24.8% | 38.8% (34.6%) | 48.4% (23.0%) |
| NaijaVox with the food names | 3.2% | 27.1% | 58.0% | 62.0% (28.6%) |

So English and Pidgin go to NaijaVox (`ASR_ENGINE_EN=naijavox`) and the other
three to Omnilingual 7B. The store's food names help NaijaVox on shop phrases
(below: food words heard 27% → 45%) without hurting plain English, but they
hurt it in the other languages, which it no longer hears.

The public sets are read news sentences, not shoppers. For the shop's own
words, `make_domain_set.py` has YarnGPT2's voices read 38 shop phrases ("I
need ororo, crayfish and okporoko", "Ina son shinkafa da wake da manja"). Some
of those voices are poor (`yoruba_male2` comes back as noise to every
listener), so compare listeners on them, don't read the numbers as absolute.
They showed the bigger problem was translation: given exactly what was said,
MADLAD turned "shinkafa" (rice) into "oats", Igbo "osikapa" (rice) into "corn"
and Yorùbá "gààrí àti èlùbọ́" into "goodbye and welcome". Shop words that
reached the English:

| | Hausa | Yorùbá | Igbo |
|---|---|---|---|
| MADLAD alone | 65% | 35% | 69% |
| with the glossary (`MT_GLOSSARY`) | 75% | 82% | 100% |
| with the glossary and 4 beams (`MT_BEAMS`) | 85% | 82% | 100% |

Translating a reply out of English is still weak, in Yorùbá most of all. The
glossary in reverse kept more food words in a round trip (Hausa 44% → 56%,
Igbo 50% → 83%, Yorùbá 39% → 44%), but only native speakers can judge the
rest.

### Running the evaluation

The public sets, on the GPU box, outside the repository (about 3.3 GB):

```bash
D=~/voice-eval-data; mkdir -p $D/fleurs $D/openslr70
for l in ha_ng yo_ng ig_ng; do
  curl -sSfL -o $D/fleurs/$l-test.tar.gz https://huggingface.co/datasets/google/fleurs/resolve/main/data/$l/audio/test.tar.gz
  curl -sSfL -o $D/fleurs/$l-test.tsv https://huggingface.co/datasets/google/fleurs/resolve/main/data/$l/test.tsv
done
for f in en_ng_female.zip en_ng_male.zip; do curl -sSfL -o $D/openslr70/$f https://www.openslr.org/resources/70/$f; done
python3 -I eval/prepare_public.py --fleurs $D/fleurs --openslr $D/openslr70 --out $D/public --per-lang 120
docker compose run --rm --no-deps -v "$PWD/eval:/app/eval:ro" -v "$D:/data" voice \
    python /app/eval/make_domain_set.py /data/domain
docker compose run --rm --no-deps -v "$PWD/eval:/app/eval:ro" -v "$D:/data" voice \
    python /app/eval/evaluate.py /data/public \
    --engines naijavox,naijavox+hints,omnilingual,omnilingual@omniASR_LLM_7B_v2 --csv /data/results-public.csv
docker compose run --rm --no-deps -v "$PWD/eval:/app/eval:ro" -v "$D:/data" voice \
    python /app/eval/evaluate.py /data/domain --engines naijavox+hints,omnilingual@omniASR_LLM_7B_v2 --translate
```

These run beside the live server (they need about 16 GB of GPU memory more)
and take about 90 minutes for the public sets. Delete `$D` when you are done.

## Evaluating with real voices

Use [`eval/PHRASES.md`](eval/PHRASES.md) to record two or three native speakers
per language, then score each listener:

```bash
docker compose run --rm --no-deps -v "$PWD/eval:/eval" voice \
    python /eval/evaluate.py /eval/recordings --engines omnilingual@omniASR_LLM_7B_v2,naijavox+hints --translate --csv /eval/results.csv
```

It reports word and character error rates per language, with and without tone
marks. With `--translate`, it also prints what each transcript means in English
next to what the speaker meant, which is what matters for the shop. Choose the
listeners with `ASR_ENGINE` and `ASR_ENGINE_EN` … `ASR_ENGINE_IG` in `.env`,
then run `docker compose up -d --force-recreate voice`.

## Running it

```bash
docker compose ps                       # running? healthy?
docker compose logs -f voice            # one line per call: task, language, seconds, timings — never words
docker compose up -d --force-recreate voice   # reloads .env (`restart` doesn't); about a minute to load
docker compose --profile caddy up -d    # after a reboot, with Caddy (or --profile tunnel)
                                        # (on Brev, the greenpack-voice service does this)
docker compose down                     # stop everything (the models stay in ./models)
git pull && docker compose build && docker compose up -d     # update
```

## Settings (`.env`)

| Variable | Default | |
|---|---|---|
| `VOICE_API_KEY` | (made by setup.sh) | The key the store sends. At least 32 characters, or the server won't start |
| `ASR_ENGINE` | `omnilingual` | `omnilingual`, `naijavox` or `stub` |
| `ASR_ENGINE_EN` … `ASR_ENGINE_IG` | (`ASR_ENGINE`) | A different listener for one language, e.g. `ASR_ENGINE_EN=naijavox`. Each listener in use is loaded once, so two of them need the memory of both |
| `MT_ENGINE` / `TTS_ENGINE` | `madlad` / `yarngpt` | or `stub` |
| `OMNI_MODEL` | `omniASR_LLM_1B_v2` | The store's server uses `omniASR_LLM_7B_v2` (~16 GB of GPU memory, 31 GB on disk; see "How accurate it is"). `omniASR_LLM_3B_v2` sits between them. A checkpoint bigger than the machine's RAM is read through a shared memory map, so `./models` must stay writable (nothing is written to it) |
| `OMNI_LANG_EN` / `NAIJAVOX_LANG_EN` | `eng_Latn` / `en` | What the store's English button means. The Pidgin codes (`pcm_Latn` / `pcm`) write Pidgin as Pidgin |
| `MT_GLOSSARY` | `on` | Put food words into English before translating Hausa, Yorùbá or Igbo, and into the shopper's language before translating a reply ([`voicebox/glossary.py`](voicebox/glossary.py)). The translator alone turned "shinkafa" (rice) into "oats" |
| `MT_BEAMS` | `4` | Beam search when translating into English (1 = greedy). Replies are always greedy: with beams, a Yorùbá reply came back in English |
| `TTS_VOICE_EN` … `TTS_VOICE_IG` | `idera`, `hausa_female1`, `yoruba_female2`, `igbo_female2` | YarnGPT2 voices (list below). The store sends Spitch voice names, which are ignored |
| `TTS_BATCH` | `1` | Pieces of a reply spoken together in one batch (a reply is cut at about 120 characters). Keep 1: batches cut Yorùbá sentences short, and the CUDA graph speaks one at a time |
| `TTS_CUDA_GRAPHS` | `on` | Speak through `GraphDecoder`, about 5× faster. `off` uses transformers' `generate` |
| `BUSY_WAIT_SECONDS` | `10` | How long a call waits for its model before answering 429 (the store says "Voice is busy"). Each model takes one job at a time, so listening never waits behind speaking |
| `MAX_AUDIO_SECONDS` | `32` | The longest recording accepted (Omnilingual stops at 40) |
| `VOICE_DOMAIN` | | The host name Caddy serves |
| `VOICE_BIND` | `127.0.0.1` | The address the server listens on. On Brev, the mesh address (`brev-start.sh` keeps it current) |
| `VOICE_TUNNEL` | — | `<user>@<proxy host>` for `brev-tunnel.sh`: the proxy's tunnel-only account |
| `VOICE_TUNNEL_PORT` | `18000` | The port the tunnel opens on the proxy's 127.0.0.1, where its Caddy forwards |

The voices are:
- English: azeez, chinenye, emma, idera, joke, jude, onye, osagie, regina, remi, saheed, tayo, umar, zainab;
- Hausa: hausa_female1 (the same file as hausa_female2), hausa_male1, hausa_male2;
- Yorùbá: yoruba_female1, yoruba_female2, yoruba_male1, yoruba_male2, yoruba_male3;
- Igbo: igbo_female1, igbo_female2, igbo_male2.

The model card lists, from most to least stable:
- yoruba_male2, yoruba_female2, yoruba_female1;
- igbo_female2, igbo_male2, igbo_female1;
- hausa_female1, hausa_female2, hausa_male2, hausa_male1.

## The API

All of these except `/health` need `Authorization: Bearer <VOICE_API_KEY>`.

| Call | Takes | Returns |
|---|---|---|
| `POST /v1/transcriptions` | multipart: `content` (16-bit PCM WAV, 8–48 kHz, mono or stereo, ≤ 32 s), `language` (`en`/`ha`/`yo`/`ig`), `special_words` (the shop's food names, comma-separated: NaijaVox reads them as Whisper's previous text; Omnilingual has no way to take them) | `{"request_id", "text", "language", "duration"}` |
| `POST /v1/translate` | `{"text", "source", "target"}` | `{"request_id", "text", "source", "target"}` |
| `POST /v1/speech` | `{"text", "language", "format": "mp3"\|"wav", "bitrate": "64k"}` | MP3 (or 24 kHz WAV) |
| `GET /v1/files?limit&cursor` | | `{"items": [{"file_id", "request_id"}], "next_cursor"}` |
| `DELETE /v1/files/{id}` | | 204 |
| `GET /v1/status` | | the engines, the device, which models are busy |
| `GET /health` | | `{"status": "ok"}`, or 503 while loading |

These are the error statuses. The store already turns each into its own message,
and never shows this server's wording.

| Status | Meaning |
|---|---|
| 401 | Bad key |
| 413 | Too large or too long |
| 415 | Not a 16-bit WAV, or not JSON |
| 422 | Too short, silent, or nothing to read out |
| 400 | Any other bad input |
| 429 | Busy, with `Retry-After` |

**Nothing is kept.**
- Recordings stay in memory: the upload is never written to a temporary file.
- The log records sizes and timings, never words.
- After each call the store lists the provider's "files" and deletes its own,
  because Spitch stores the audio. This server has no audio to store. Its list
  holds only the request ids of recent listening and speaking calls (no audio,
  no text), for ten minutes, so that clean-up step finds what it looks for and
  finishes quietly.

## Working on it

The tests need no GPU and none of the model libraries:

```bash
pip install starlette uvicorn python-multipart httpx numpy scipy pytest
python3 -m pytest -q
```

To run the server locally with stand-in engines (they return "stub transcript …" and a tone):

```bash
VOICE_API_KEY=$(openssl rand -hex 32) ASR_ENGINE=stub MT_ENGINE=stub TTS_ENGINE=stub \
  HOST=127.0.0.1 PORT=4556 python3 -m voicebox
```

Then point a local `next dev` at it with `SPITCH_BASE_URL=http://127.0.0.1:4556` and
`SPITCH_API_KEY` set to the same key.

## Acknowledgements

This project uses the universal romanizer software 'uroman' written by Ulf
Hermjakob, USC Information Sciences Institute (2015-2020). It also uses:
- YarnGPT2 by Saheed Azeez;
- WavTokenizer by Shengpeng Ji et al., through the decoder code packaged in OuteTTS 0.2.3 (Apache-2.0);
- Meta's Omnilingual ASR and fairseq2;
- Google's MADLAD-400;
- NaijaVox by Axiveri.
