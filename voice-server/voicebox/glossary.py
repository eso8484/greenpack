"""Food words the translator gets wrong, put into English before it reads them.

MADLAD-400 3B translates everyday Hausa, Yorùbá and Igbo, but not the words a
food shop lives on. Given exactly what a shopper said, it turned Hausa
"shinkafa da wake da manja" (rice, beans and palm oil) into "beans and oats and
mangoes", Igbo "osikapa" (rice) into "corn" and Yorùbá "gààrí àti èlùbọ́"
(garri and yam flour) into "goodbye and welcome". So before a sentence is
translated to English, each word below is replaced by its English, and MADLAD
translates the rest around it. Measured on 28 shop phrases (eval/), the shop
words that reach the English went from 65% to 85% in Hausa, 35% to 76% in
Yorùbá and 69% to 100% in Igbo.

Only words with one meaning in a shopper's sentence are listed. Left out on
purpose: Yorùbá "ẹyin" (eggs, but also "you all"), Igbo "ji" (yam, but also a
common verb), "azụ" (fish, but also "back") and "ose"/"ọsẹ" (pepper or week),
and Hausa "mai" (oil, but also "one who has"). Matching ignores case and tone
marks, because the listener's tone marks are unreliable; a key written with
them matches the same letters without them.
"""

from __future__ import annotations

import re
import unicodedata

GLOSSARY: dict[str, dict[str, str]] = {
    "ha": {
        "shinkafa": "rice",
        "shinkafar": "rice",
        "wake": "beans",
        "manja": "palm oil",
        "man ja": "palm oil",
        "jan mai": "palm oil",
        "man gyada": "groundnut oil",
        "man shanu": "butter",
        "gari": "garri",
        "garri": "garri",
        "sukari": "sugar",
        "suga": "sugar",
        "madara": "milk",
        "taliya": "spaghetti",
        "makaroni": "macaroni",
        "ƙwai": "eggs",
        "kwai": "eggs",
        "gishiri": "salt",
        "doya": "yam",
        "tumatir": "tomatoes",
        "tumatur": "tomatoes",
        "tumatiri": "tomatoes",
        "albasa": "onions",
        "gyada": "groundnuts",
        "fulawa": "flour",
        "barkono": "pepper",
        "tattasai": "pepper",
        "attaruhu": "pepper",
        "tarugu": "pepper",
        "kifi": "fish",
        "kifin": "fish",
        "nama": "meat",
        "naman": "meat",
        "kaza": "chicken",
        "masara": "maize",
        "alkama": "wheat",
        "zuma": "honey",
        "shayi": "tea",
        "burodi": "bread",
        "dabino": "dates",
    },
    "yo": {
        "ìrẹsì": "rice",
        "ẹ̀wà": "beans",
        "epo pupa": "palm oil",
        "òróró": "vegetable oil",
        "iyọ̀": "salt",
        "ṣúgà": "sugar",
        "suga": "sugar",
        "mílíìkì": "milk",
        "mílíkì": "milk",
        "gààrí": "garri",
        "garri": "garri",
        "gari": "garri",
        "èlùbọ́": "yam flour",
        "iṣu": "yam",
        "àlùbọ́sà": "onions",
        "ata": "pepper",
        "ẹja": "fish",
        "ẹran": "meat",
        "adìẹ": "chicken",
        "tòmátì": "tomatoes",
        "ẹ̀pà": "groundnuts",
        "agbado": "maize",
        "ògì": "pap",
        "búrẹ́dì": "bread",
        "àpò": "bag",
        "àpótí": "box",
        "ìdílé": "family",
    },
    "ig": {
        "osikapa": "rice",
        "agwa": "beans",
        "mmanụ nkwụ": "palm oil",
        "nnu": "salt",
        "akwa": "eggs",
        "shuga": "sugar",
        "mmiri ara ehi": "milk",
        "ọkụkọ": "chicken",
        "anụ": "meat",
        "yabasị": "onions",
    },
}

# The other way, for the spoken replies: English food words put into the
# shopper's language before MADLAD translates the rest. It turned "beans" into
# Hausa "dankali" (potatoes) and "oil" into "man shanu" (butter).
FROM_ENGLISH: dict[str, dict[str, str]] = {
    "ha": {
        "tomato paste": "tomato paste",  # said in English; keeps "tomato" whole
        "rice": "shinkafa", "beans": "wake", "palm oil": "manja", "vegetable oil": "man girki",
        "groundnut oil": "man gyada", "sugar": "sukari", "milk": "madara", "spaghetti": "taliya",
        "egg": "ƙwai", "eggs": "ƙwai", "salt": "gishiri", "yam": "doya", "yams": "doya",
        "tomato": "tumatir", "tomatoes": "tumatir", "onion": "albasa", "onions": "albasa",
        "groundnuts": "gyada", "flour": "fulawa", "pepper": "barkono", "fish": "kifi", "meat": "nama",
        "chicken": "kaza", "bread": "burodi", "tea": "shayi", "honey": "zuma",
    },
    "yo": {
        "tomato paste": "tomato paste",  # said in English; keeps "tomato" whole
        "rice": "ìrẹsì", "beans": "ẹ̀wà", "palm oil": "epo pupa", "vegetable oil": "òróró", "salt": "iyọ̀",
        "sugar": "ṣúgà", "milk": "mílíìkì", "yam flour": "èlùbọ́", "yam": "iṣu", "yams": "iṣu",
        "onion": "àlùbọ́sà", "onions": "àlùbọ́sà", "pepper": "ata", "fish": "ẹja", "meat": "ẹran",
        "chicken": "adìẹ", "tomato": "tòmátì", "tomatoes": "tòmátì", "egg": "ẹyin", "eggs": "ẹyin",
        "groundnuts": "ẹ̀pà", "bread": "búrẹ́dì",
    },
    "ig": {
        "tomato paste": "tomato paste",  # said in English; keeps "tomato" whole
        "rice": "osikapa", "beans": "agwa", "palm oil": "mmanụ nkwụ", "salt": "nnu", "egg": "akwa",
        "eggs": "akwa", "sugar": "shuga", "milk": "mmiri ara ehi", "chicken": "ọkụkọ", "meat": "anụ",
        "onion": "yabasị", "onions": "yabasị", "yam": "ji", "yams": "ji", "fish": "azụ", "pepper": "ose",
    },
}

# A word: letters and the tone marks on them, with ' or ’ inside (n'ụlọ, al'ada).
_LETTER = r"(?:[^\W\d_]|[\u0300-\u036f])"
_WORD = re.compile(rf"{_LETTER}+(?:['’]{_LETTER}+)*")


def bare(text: str) -> str:
    """Lower case, no tone marks or dots below: "Ẹ̀wà" → "ewa"."""
    decomposed = unicodedata.normalize("NFD", text.lower())
    return unicodedata.normalize("NFC", "".join(c for c in decomposed if unicodedata.category(c) != "Mn"))


def _entries(table: dict[str, str]) -> list[tuple[tuple[str, ...], str]]:
    entries = {tuple(bare(word) for word in key.split()): english for key, english in table.items()}
    # Longest first, so "epo pupa" wins over anything starting with "epo".
    return sorted(entries.items(), key=lambda item: -len(item[0]))


_CACHE: dict[tuple[str, str], list[tuple[tuple[str, ...], str]]] = {}


def to_english_words(text: str, language: str) -> str:
    """Replace the glossary's food words in `text` with their English."""
    return _replace(text, language, GLOSSARY)


def from_english_words(text: str, language: str) -> str:
    """Replace English food words in `text` with the shopper's language's."""
    return _replace(text, language, FROM_ENGLISH)


def _replace(text: str, language: str, tables: dict[str, dict[str, str]]) -> str:
    if language not in tables or not text:
        return text
    cache_key = ("to" if tables is GLOSSARY else "from", language)
    entries = _CACHE.get(cache_key)
    if entries is None:
        entries = _CACHE[cache_key] = _entries(tables[language])
    text = unicodedata.normalize("NFC", text)
    words = list(_WORD.finditer(text))
    keys = [bare(m.group(0)) for m in words]
    out: list[str] = []
    last = 0  # end of the text already copied
    i = 0
    while i < len(words):
        for key, english in entries:
            n = len(key)
            if tuple(keys[i : i + n]) == key:
                first, final = words[i], words[i + n - 1]
                out.append(text[last : first.start()])
                out.append(english[:1].upper() + english[1:] if first.group(0)[:1].isupper() else english)
                last = final.end()
                i += n
                break
        else:
            i += 1
    out.append(text[last:])
    return "".join(out)
