"""
Build the jam's background places (restaurant, pub, stadium, beach, campfire)
and crowd reactions from real recordings on Freesound, all CC0 (public domain).

    python scripts/make_ambience.py <download-folder>

For each sound it checks the Freesound page says CC0, downloads the
high-quality preview, then:
  - backgrounds: picks the steadiest stretch (no sudden shouts or bangs), makes
    it loop without a join (the end crossfades into the start) and sets the
    loudness
  - reactions (applause, cheers): trims the start, fades out, sets the loudness
and writes public/samples/ambience/<name>.mp3. Downloads are kept, so running
it again only re-processes.

Needs: pip install soundfile numpy
"""
import re
import sys
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

OUT = Path(__file__).resolve().parent.parent / "public" / "samples" / "ambience"
UA = {"User-Agent": "Mozilla/5.0 (PianoPath sample builder)"}
CC0 = "creativecommons.org/publicdomain/zero"
SEAM = 3.0
BED_RMS = 0.05

# name, Freesound id, author, title, kind, seconds, loudness (RMS; reactions only)
SOURCES = [
    ("restaurant", 422097, "felix.blume", "Restaurant Atmosphere (crowded)", "bed", 60, None),
    ("pub", 376456, "domasmo", "Pub in Cambridge", "bed", 60, None),
    # A TV-broadcast crowd mix: steady and not too close to any one shouting fan.
    ("stadium", 39733, "huubjeroen", "noise#01 (crowd at a Feyenoord game, De Kuip)", "bed", 60, None),
    ("beach", 531015, "Noted451", "Ocean Waves", "bed", 60, None),
    ("campfire", 248303, "Duophonic", "campfire in a forest at night", "bed", 60, None),
    ("applause-small", 462362, "Breviceps", "Small applause", "shot", 4.5, 0.07),
    ("applause-polite", 500977, "nervousneal", "Applause, small audience", "shot", 9, 0.08),
    ("pub-cheer", 400590, "misjoc", "Small crowd cheering", "shot", 5.5, 0.1),
    ("pub-applause", 139973, "jessepash", "Crowd.Yay.Applause.25ppl.Long", "shot", 11, 0.11),
    ("stadium-roar", 130568, "benfree", "RoaringCrowd", "shot", 7, 0.13),
    ("stadium-cheer", 397434, "FoolBoyMedia", "Crowd Cheer", "shot", 11, 0.15),
]


def fetch(url: str) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read()


def download(sid: int, cache: Path) -> Path:
    dest = cache / f"{sid}.mp3"
    if dest.exists():
        return dest
    page = fetch(f"https://freesound.org/s/{sid}/").decode("utf-8", "replace")
    if CC0 not in page:
        raise SystemExit(f"Sound {sid} is not marked CC0 on Freesound; not using it.")
    m = re.search(rf"https://cdn\.freesound\.org/previews/\d+/{sid}_\d+-hq\.mp3", page)
    if not m:
        raise SystemExit(f"No preview found for sound {sid}.")
    dest.write_bytes(fetch(m[0]))
    return dest


def load(path: Path) -> tuple[np.ndarray, int]:
    x, sr = sf.read(str(path), always_2d=True, dtype="float32")
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    return x[:, :2], sr


def frame_db(x: np.ndarray, sr: int, hop: float = 0.5) -> np.ndarray:
    n = int(sr * hop)
    frames = len(x) // n
    rms = np.sqrt(np.mean(x[: frames * n].reshape(frames, n, -1) ** 2, axis=(1, 2)) + 1e-12)
    return 20 * np.log10(rms)


def steadiest(x: np.ndarray, sr: int, seconds: float) -> int:
    """Start sample of the stretch whose loudness changes least (and has no big peaks)."""
    hop = 0.5
    db = frame_db(x, sr, hop)
    span = int(seconds / hop)
    if len(db) <= span:
        return 0
    best, best_cost = 0, float("inf")
    for i in range(len(db) - span):
        w = db[i : i + span]
        cost = w.std() + 0.5 * (w.max() - np.median(w))
        if cost < best_cost:
            best, best_cost = i, cost
    return int(best * hop * sr)


def loop(x: np.ndarray, sr: int, seconds: float) -> np.ndarray:
    """`seconds` of sound that loops without a join: the extra tail fades into the start."""
    length = int(seconds * sr)
    fade = int(SEAM * sr)
    need = length + fade
    if len(x) < need:
        raise SystemExit(f"Recording too short for a {seconds}s loop.")
    start = steadiest(x, sr, need / sr)
    seg = x[start : start + need]
    out = seg[:length].copy()
    t = np.linspace(0, 1, fade, endpoint=False)[:, None]
    out[:fade] = seg[:fade] * np.sin(t * np.pi / 2) + seg[length:need] * np.cos(t * np.pi / 2)
    return out


def trim(x: np.ndarray, sr: int, seconds: float) -> np.ndarray:
    level = np.abs(x).max(axis=1)
    start = max(0, int(np.argmax(level > level.max() * 0.08)) - int(0.03 * sr))
    seg = x[start : start + int(seconds * sr)].copy()
    fade_in = int(0.015 * sr)
    seg[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    fade_out = int(min(1.5, len(seg) / sr * 0.3) * sr)
    seg[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None] ** 1.5
    return seg


def set_loudness(x: np.ndarray, rms: float) -> np.ndarray:
    y = x * (rms / max(1e-9, float(np.sqrt(np.mean(x**2)))))
    peak = np.abs(y).max()
    return y * (0.97 / peak) if peak > 0.97 else y


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, sid, author, title, kind, seconds, rms in SOURCES:
        x, sr = load(download(sid, cache))
        y = set_loudness(loop(x, sr, seconds), BED_RMS) if kind == "bed" else set_loudness(trim(x, sr, seconds), rms)
        sf.write(str(OUT / f"{name}.mp3"), np.clip(y, -1, 1), sr, format="MP3", bitrate_mode="VARIABLE", compression_level=0.6)
        size = (OUT / f"{name}.mp3").stat().st_size
        print(f"{name:16} {len(y) / sr:5.1f}s {size / 1024:6.0f} KB  <- \"{title}\" by {author} (freesound.org/s/{sid})")
    total = sum(f.stat().st_size for f in OUT.glob("*.mp3"))
    print(f"total {total / 1024 / 1024:.1f} MB")


if __name__ == "__main__":
    main()
