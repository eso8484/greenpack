"""Shop requests, read out by YarnGPT2's Nigerian voices, for evaluate.py.

Synthetic speech can't replace native speakers (PHRASES.md is for that), but it
carries the shop's own words (garri, ororo, okporoko, Indomie, shinkafa, ìrẹsì,
osikapa) that no public test set has. So it shows whether a listener, and the
store's food-name hints, get those words right.

Each clip gets <name>.txt, the sentence the voice was given, and <name>.kw.txt,
the shop words that must come back ("a|b" accepts either spelling; one group
per line). Hausa, Yorùbá and Igbo clips also get <name>.en.txt, what the
sentence means, and <name>.enkw.txt, the words its English must contain, so
evaluate.py --translate can check the translation too.

  docker compose run --rm --no-deps -v "$PWD/eval:/eval" -v ~/voice-eval-data:/data \\
      voice python /eval/make_domain_set.py /data/domain
"""

from __future__ import annotations

import os
import shutil
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

# (sentence, shop words it must come back with[, English meaning, words the
# English must contain]).
PHRASES: dict[str, list[tuple]] = {
    # English and Pidgin: both are spoken into "en" in the store.
    "en": [
        ("I want rice, beans, palm oil and garri.", ["rice", "beans", "palm oil", "garri|gari"]),
        ("Please add two bags of rice and take out the spaghetti.", ["rice", "spaghetti"]),
        ("Abeg add one crate of eggs and two tins of Peak milk.", ["eggs", "peak", "milk"]),
        ("I no dey chop beans, abeg remove am.", ["beans"]),
        ("Change the yam flour to semovita.", ["yam flour", "semovita"]),
        ("Add Indomie noodles, Maggi cubes and tomato paste.", ["indomie", "noodles", "maggi", "tomato paste"]),
        ("I need ororo, crayfish and okporoko.", ["ororo", "crayfish", "okporoko"]),
        ("Change the custard to pap and add Milo.", ["custard", "pap", "milo"]),
        ("Add egusi, ugu and dry fish for my soup.", ["egusi", "ugu|ugwu", "dry fish"]),
        ("We are five at home, two adults and three children. Which box should I buy?", ["five|5", "box"]),
        ("My budget na fifty thousand naira. Wetin I fit get?", ["fifty thousand|50000|50 000", "naira"]),
        ("Put elubo, semolina and two packs of macaroni.", ["elubo", "semolina", "macaroni"]),
    ],
    "ha": [
        ("Ina son shinkafa da wake da manja.", ["shinkafa", "wake", "manja"], 'I want rice, beans and palm oil.', ['rice', 'beans', 'palm oil']),
        ("Don Allah ka ƙara buhun shinkafa biyu.", ["shinkafa", "biyu"], 'Please add two bags of rice.', ['rice', 'two|2']),
        ("Mu mutum biyar ne a gida.", ["biyar"], 'We are five people at home.', ['five|5']),
        ("Ina son gari da sukari da madara.", ["gari|garri", "sukari", "madara"], 'I want garri, sugar and milk.', ['garri|gari|cassava', 'sugar', 'milk']),
        ("Cire taliya, ba na so.", ["taliya"], "Take out the spaghetti, I don't want it.", ['spaghetti|pasta|macaroni|noodles']),
        ("Ka ƙara ƙwai da Indomie.", ["ƙwai|kwai", "indomie"], 'Add eggs and Indomie.', ['egg|eggs', 'indomie|noodles']),
        ("Ina son mai da gishiri da Maggi.", ["gishiri", "maggi"], 'I want oil, salt and Maggi.', ['oil', 'salt', 'maggi|seasoning']),
        ("Ka saka doya da tumatir.", ["doya", "tumatir"], 'Put in yam and tomatoes.', ['yam|yams', 'tomato|tomatoes']),
        ("Nawa ne kuɗin akwatin iyali?", ["akwatin", "iyali"], 'How much is the family box?', ['how much|price|cost', 'family']),
        ("Na gode, shi ke nan.", [], "Thank you, that's all.", ['thank|thanks']),
    ],
    "yo": [
        ("Mo fẹ́ ìrẹsì, ẹ̀wà àti epo pupa.", ["ìrẹsì", "ẹ̀wà", "epo pupa"], 'I want rice, beans and palm oil.', ['rice', 'beans', 'palm oil|red oil']),
        ("Ẹ jọ̀ọ́, ẹ fi àpò ìrẹsì méjì kún un.", ["ìrẹsì", "méjì"], 'Please add two bags of rice.', ['rice', 'two|2']),
        ("Èèyàn mẹ́rin ni wá nílé.", ["mẹ́rin"], 'We are four people at home.', ['four|4']),
        ("Mo fẹ́ gààrí àti èlùbọ́.", ["gààrí|garri|gari", "èlùbọ́|elubo"], 'I want garri and yam flour.', ['garri|gari|cassava', 'yam flour|elubo|amala']),
        ("Ẹ yọ spaghetti kúrò.", ["spaghetti"], 'Take out the spaghetti.', ['spaghetti']),
        ("Ẹ fi ẹyin àti Indomie kún un.", ["ẹyin", "indomie"], 'Add eggs and Indomie.', ['egg|eggs', 'indomie|noodles']),
        ("Mo fẹ́ òróró, iyọ̀ àti Maggi.", ["òróró|ororo", "iyọ̀", "maggi"], 'I want vegetable oil, salt and Maggi.', ['oil', 'salt', 'maggi|seasoning']),
        ("Èló ni àpótí ìdílé?", ["àpótí", "ìdílé"], 'How much is the family box?', ['how much|price|cost', 'family']),
        ("Ẹ ṣé, ó tó bẹ́ẹ̀.", [], "Thank you, that's enough.", ['thank|thanks']),
    ],
    "ig": [
        ("Achọrọ m osikapa, agwa na mmanụ nkwụ.", ["osikapa", "agwa", "mmanụ nkwụ"], 'I want rice, beans and palm oil.', ['rice', 'beans', 'palm oil']),
        ("Biko, tinyekwuo akpa osikapa abụọ.", ["osikapa", "abụọ"], 'Please add two more bags of rice.', ['rice', 'two|2']),
        ("Anyị dị mmadụ anọ n'ụlọ.", ["anọ"], 'We are four people at home.', ['four|4']),
        ("Achọrọ m garri na ogbono.", ["garri|gari", "ogbono"], 'I want garri and ogbono.', ['garri|gari|cassava', 'ogbono']),
        ("Biko wepụ spaghetti.", ["spaghetti"], 'Please take out the spaghetti.', ['spaghetti']),
        ("Tinye akwa na Indomie.", ["akwa", "indomie"], 'Add eggs and Indomie.', ['egg|eggs', 'indomie|noodles']),
        ("Achọrọ m nnu na Maggi.", ["nnu", "maggi"], 'I want salt and Maggi.', ['salt', 'maggi|seasoning']),
        ("Ego ole ka igbe ezinụlọ ahụ bụ?", ["igbe", "ezinụlọ"], 'How much is that family box?', ['how much|price|cost', 'family']),
        ("Daalụ, nke ahụ zuru.", [], 'Thank you, that is enough.', ['thank|thanks']),
    ],
}

VOICES = {
    "en": ["idera", "jude", "joke", "osagie"],
    "ha": ["hausa_female1", "hausa_male1", "hausa_female2"],
    "yo": ["yoruba_female2", "yoruba_male2", "yoruba_female1"],
    "ig": ["igbo_female2", "igbo_male2", "igbo_female1"],
}


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = sys.argv[1]
    if os.path.isdir(out):
        shutil.rmtree(out)

    from voicebox.audio import encode_wav
    from voicebox.config import load_settings
    from voicebox.engines import SPEAKERS_DIR, WAVTOKENIZER_DIR, YARNGPT_DIR, pick_device
    from voicebox.engines.yarngpt import YarnTTS

    settings = load_settings(require_key=False)
    models = settings.models_dir
    tts = YarnTTS(
        model_dir=os.path.join(models, YARNGPT_DIR),
        wavtokenizer_dir=os.path.join(models, WAVTOKENIZER_DIR),
        speakers_dir=os.path.join(models, SPEAKERS_DIR),
        device=pick_device(settings.device),
        voices={lang: names[0] for lang, names in VOICES.items()},
    )
    count = 0
    for lang, phrases in PHRASES.items():
        folder = os.path.join(out, lang)
        os.makedirs(folder, exist_ok=True)
        for voice in VOICES[lang]:
            # One voice at a time: swap the speaker the engine prompts with.
            tts._speakers[lang] = tts._load_speaker(os.path.join(models, SPEAKERS_DIR), lang, voice)
            for i, (text, keywords, *english) in enumerate(phrases, 1):
                stem = f"{voice}-{i:02d}"
                samples = tts.synthesize(text, lang)
                with open(os.path.join(folder, stem + ".wav"), "wb") as f:
                    f.write(encode_wav(samples, tts.sample_rate))
                with open(os.path.join(folder, stem + ".txt"), "w", encoding="utf-8") as f:
                    f.write(text + "\n")
                with open(os.path.join(folder, stem + ".kw.txt"), "w", encoding="utf-8") as f:
                    f.write("\n".join(keywords) + ("\n" if keywords else ""))
                if english:
                    meaning, english_keywords = english
                    with open(os.path.join(folder, stem + ".en.txt"), "w", encoding="utf-8") as f:
                        f.write(meaning + "\n")
                    with open(os.path.join(folder, stem + ".enkw.txt"), "w", encoding="utf-8") as f:
                        f.write("\n".join(english_keywords) + "\n")
                count += 1
        print(f"{lang}: {len(phrases) * len(VOICES[lang])} clips", flush=True)
    print(f"{count} clips in {out}")


if __name__ == "__main__":
    main()
