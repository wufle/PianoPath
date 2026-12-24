"""
Record every phrase the app says with a natural neural voice (Kokoro, Apache-2.0).

    npx tsx scripts/list-phrases.ts voice-phrases.json
    python scripts/make_voice.py voice-phrases.json public/voice/heart <model-dir> af_heart
    python scripts/make_voice.py voice-phrases.json public/voice/mc <model-dir> am_fenrir mc

Arguments: phrase list, output folder, model folder, Kokoro voice, and an optional
style ("mc" = hype rapper ad-libs, a little faster).

<model-dir> holds kokoro-v1.0.int8.onnx (as kokoro.int8.onnx) and voices-v1.0.bin
(as voices.bin) from https://github.com/thewh1teagle/kokoro-onnx/releases.
Needs: pip install kokoro-onnx soundfile. Existing clips are kept, so only new or
changed phrases are recorded; clips for phrases that no longer exist are removed.
"""
import json
import re
import sys
import zlib
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro


def for_voice(text: str) -> str:
    """Spellings that help the voice say music words (and slang) the right way."""
    t = text.replace("A B C D E F G", "Eigh, B, C, D, E, F, G")
    # The note A, not the word "a".
    t = re.sub(r"\b(on|for|at|and|of|is|with|The|the|Press|press) A\b", r"\1 Eigh", t)
    t = re.sub(r"\bA (major|minor|seven)\b", r"Eigh \1", t)
    # Rhythm syllables.
    t = re.sub(r"\b([Tt])i-ti\b", lambda m: ("T" if m.group(1) == "T" else "t") + "ee-tee", t)
    # A long, held "too" (written "too-oo" on screen).
    t = re.sub(r"\b([Tt])oo(?:-oo)+\b", lambda m: m.group(1) + "ooo", t)
    t = re.sub(r"\b([Tt])a\b", lambda m: ("T" if m.group(1) == "T" else "t") + "ah", t)
    # Slang.
    t = re.sub(r"\bBig W\b", "Big dub", t)
    t = t.replace("GOAT", "goat")
    t = t.replace("“", '"').replace("”", '"').replace("’", "'")
    return t


# Hype-man ad-libs for the MC voice. Teen-level swagger, no swearing. Big pools and
# plenty of lines with no ad-lib at all, so he doesn't open every sentence with "Yo".
MC_OPEN = [
    "Ayy! ", "Okay okay! ", "Sheesh! ", "Let's get it! ", "Yeah! ", "Whoa! ", "Hold up! ",
    "Oh snap! ", "Ooh! ", "Boom! ", "Mm-hm! ", "Uh-huh! ", "Yo! ", "", "", "", "",
]
MC_CLOSE = [
    " Let's go!", " That's hard.", " You cooked!", " Big moves.", " Facts.", " Goated!", " No cap.",
    " Straight fire.", " Too easy.", " Clean!", " Respect.", " On point.", " Keep rollin'.",
    " Main character energy.", "", "", "", "",
]
MC_LEAD = [
    "Listen up. ", "Check it. ", "Alright, peep this. ", "Okay, here we go. ", "Real talk. ",
    "Mic check. ", "Stay with me. ", "Yo. ", "", "", "", "",
]
MC_SETUP = ["Real quick. ", "Okay, joke time. ", "Hold up, hold up. ", "You ready? ", "Yo, real quick. ", ""]
MC_PUNCH = [" Ha! Got 'em.", " Ba-dum tss!", " I'm here all week!", " Ha! Too good.", " Okay, okay, that was bad.", ""]
MC_HINT_IN = ["Psst. ", "Quick one. ", "Here's the move. ", "Trust me. ", "Real talk. ", ""]
MC_HINT_OUT = [". You got this.", ". Easy.", ". Watch this.", ". Smooth.", "."]


def mc_style(text: str, kind: str = "line") -> str:
    """Turn a line into MC Keys' hype delivery. The same line always gets the same ad-libs."""
    h = zlib.crc32(text.encode("utf8"))
    pick = lambda options, salt: options[(h >> salt) % len(options)]  # noqa: E731
    if kind == "call":  # a hop to play right now: no ad-libs
        return text
    if kind == "setup":
        return pick(MC_SETUP, 5) + text
    if kind == "punchline":
        return text + pick(MC_PUNCH, 9)
    if kind == "hint":
        bare = re.sub(r"^[\w' ]{1,20}[!:] ", "", text).rstrip(".!")
        return pick(MC_HINT_IN, 13) + bare + pick(MC_HINT_OUT, 17)
    short = len(text) <= 48
    if short and text.endswith("!"):  # praise and feedback
        opener, closer = pick(MC_OPEN, 3), pick(MC_CLOSE, 11)
        if (h >> 21) % 3 == 0:  # sometimes just one ad-lib, not both
            opener = ""
        return opener + text + closer
    if short:
        return pick(MC_OPEN, 3) + text
    return pick(MC_LEAD, 7) + text  # instructions: keep them clear


def main() -> None:
    phrases = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    out = Path(sys.argv[2])
    model = Path(sys.argv[3])
    voice = sys.argv[4] if len(sys.argv) > 4 else "af_heart"
    style = sys.argv[5] if len(sys.argv) > 5 else ""
    speed = 1.08 if style == "mc" else 0.95
    out.mkdir(parents=True, exist_ok=True)
    kokoro = Kokoro(str(model / "kokoro.int8.onnx"), str(model / "voices.bin"))

    keys = []
    for i, p in enumerate(phrases):
        key, text = p["key"], p["text"]
        keys.append(key)
        path = out / f"{key}.mp3"
        if path.exists():
            continue
        line = mc_style(text, p.get("kind", "line")) if style == "mc" else text
        samples, rate = kokoro.create(for_voice(line), voice=voice, speed=speed, lang="en-us")
        sf.write(path, samples, rate, format="MP3", compression_level=0.75)
        print(f"[{i + 1}/{len(phrases)}] {line[:70]}", flush=True)

    # Remove clips for phrases that no longer exist.
    for f in out.glob("*.mp3"):
        if f.stem not in keys:
            f.unlink()
    (out / "manifest.json").write_text(json.dumps(sorted(keys)), encoding="utf8")
    print(f"{len(keys)} phrases in {out}")


if __name__ == "__main__":
    main()
