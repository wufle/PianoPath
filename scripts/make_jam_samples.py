"""
Build the jam band's recorded instruments from free sample libraries.

    python -E -P scripts/make_jam_samples.py [cache-dir] [set ...]

Downloads only the recordings it needs from GitHub into the cache folder (kept,
so re-runs are quick; default ../PianoPath-sample-cache, outside the repo),
then trims, loops, levels and tunes them and writes
public/samples/jam/<set>/*.mp3 plus public/samples/jam/manifest.json.
Name some sets after the cache folder to rebuild only those (the rest of the
manifest is kept). Set GITHUB_TOKEN to avoid GitHub's hourly limit on listings.
Needs: pip install soundfile numpy

Sources (all free for any use; CC-BY ones are credited in Settings and README):
  Virtuosity Drums       Versilian Studios & Karoryfer (CC0)  sfzinstruments/virtuosity_drums
  Swirly Drums (brushes) Karoryfer (CC0)                      sfzinstruments/karoryfer.swirly-drums
  Body percussion        (CC0)                                sfzinstruments/body_percussion
  VCSL percussion, mallets, upright piano, harmonica (CC0)    sgossner/VCSL
  VSCO 2 CE strings + brass, Versilian Studios (CC0)          sgossner/VSCO-2-CE
  Black and Green Guitars, Karoryfer (CC0)                    sfzinstruments/karoryfer.black-and-green-guitars
  Shinyguitar acoustic, Karoryfer (CC0)                       sfzinstruments/karoryfer.shinyguitar
  Growlybass, Karoryfer (CC0)                                 sfzinstruments/karoryfer.growlybass
  Black and Blue Basses, Karoryfer (CC0)                      sfzinstruments/karoryfer.black-and-blue-basses
  D. Smolken double bass (CC0)                                sfzinstruments/dsmolken.double-bass
  Weresax (alto sax), Karoryfer (CC0)                         sfzinstruments/karoryfer.weresax
  Legato vocal tutorial, sung "ah" (CC0)                      sfzinstruments/legato_vocal_tutorial
  jRhodes3d by Jeff Learman (CC-BY 4.0)                       sfzinstruments/jlearman.jRhodes3d
  Wurlitzer EP200 by Greg Sullivan (CC-BY 3.0)                sfzinstruments/GregSullivan.E-Pianos
"""
from __future__ import annotations

import json
import math
import os
import re
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "samples" / "jam"
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "PianoPath-sample-cache"
ONLY = set(sys.argv[2:])

REPOS = {
    "vd": "sfzinstruments/virtuosity_drums",
    "swirly": "sfzinstruments/karoryfer.swirly-drums",
    "body": "sfzinstruments/body_percussion",
    "vcsl": "sgossner/VCSL",
    "vsco": "sgossner/VSCO-2-CE",
    "bng": "sfzinstruments/karoryfer.black-and-green-guitars",
    "shiny": "sfzinstruments/karoryfer.shinyguitar",
    "growly": "sfzinstruments/karoryfer.growlybass",
    "bnb": "sfzinstruments/karoryfer.black-and-blue-basses",
    "smolken": "sfzinstruments/dsmolken.double-bass",
    "weresax": "sfzinstruments/karoryfer.weresax",
    "vocal": "sfzinstruments/legato_vocal_tutorial",
    "rhodes": "sfzinstruments/jlearman.jRhodes3d",
    "epianos": "sfzinstruments/GregSullivan.E-Pianos",
}

NOTE = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}


def note_midi(name: str) -> int:
    """'eb3', 'F#1', 'A#2', 'Bb1', 'db4' -> MIDI with C4 = 60 (the library's own octave may differ)."""
    m = re.fullmatch(r"([a-gA-G])([#sb]?)(-?\d)", name.strip())
    if not m:
        raise ValueError(f"bad note name {name!r}")
    pc = NOTE[m[1].lower()] + {"#": 1, "s": 1, "b": -1, "": 0}[m[2]]
    return (int(m[3]) + 1) * 12 + pc


# ---------------------------------------------------------------- GitHub


def http(url: str) -> bytes:
    headers = {"User-Agent": "PianoPath sample builder"}
    token = os.environ.get("GITHUB_TOKEN")
    if token and "api.github.com" in url:
        headers["Authorization"] = f"Bearer {token}"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001 - retry any network error
            if attempt == 3:
                raise RuntimeError(f"download failed: {url}: {e}") from e
    return b""


_trees: dict[str, list[str]] = {}


def tree(repo: str) -> list[str]:
    """Every file path in a repository (cached)."""
    if repo in _trees:
        return _trees[repo]
    dest = CACHE / "_trees" / f"{repo}.json"
    if not dest.exists():
        data = json.loads(http(f"https://api.github.com/repos/{REPOS[repo]}/git/trees/HEAD?recursive=1"))
        if data.get("truncated"):
            raise RuntimeError(f"{repo}: file listing truncated")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(json.dumps([t["path"] for t in data["tree"] if t["type"] == "blob"]), encoding="utf8")
    _trees[repo] = json.loads(dest.read_text(encoding="utf8"))
    return _trees[repo]


def fetch(repo: str, path: str) -> Path:
    dest = CACHE / repo / path
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = http(f"https://raw.githubusercontent.com/{REPOS[repo]}/HEAD/{urllib.parse.quote(path)}")
    if len(data) < 1000:
        raise RuntimeError(f"{repo}/{path}: got {len(data)} bytes (missing, or stored with Git LFS?)")
    dest.write_bytes(data)
    return dest


# ---------------------------------------------------------------- audio helpers


def load(p: Path) -> tuple[np.ndarray, int]:
    x, sr = sf.read(str(p), always_2d=True, dtype="float32")
    return x, sr


def stereo(x: np.ndarray) -> np.ndarray:
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x[:, :2]


def mix(parts: list[np.ndarray]) -> np.ndarray:
    n = max(len(p) for p in parts)
    return sum(np.pad(p, ((0, n - len(p)), (0, 0))) for p in parts)


def trim(x: np.ndarray, sr: int, max_len: float, fade: float, threshold: float = 0.02) -> np.ndarray:
    """Cut silence before the attack, shorten to max_len with a smooth fade-out, drop a silent tail."""
    level = np.abs(x).max(axis=1)
    peak = level.max()
    if peak <= 0:
        return x[: int(sr * 0.05)]
    start = max(0, int(np.argmax(level > peak * threshold)) - int(sr * 0.002))
    x = x[start : start + int(sr * max_len)].copy()
    above = np.nonzero(np.abs(x).max(axis=1) > peak * 0.001)[0]
    if len(above):
        x = x[: above[-1] + 1]
    n = min(len(x), int(sr * fade))
    if n > 0:
        x[-n:] *= (0.5 + 0.5 * np.cos(np.linspace(0, math.pi, n)))[:, None]
    return x


def bake_loop(x: np.ndarray, sr: int, max_len: float) -> tuple[np.ndarray, tuple[float, float] | None]:
    """
    A seamless loop for a held note: pick a steady stretch after the attack and
    crossfade its end into the audio just before its start, so playback can jump
    from the loop end back to the loop start without a click. Returns the
    shortened sound and the loop (start, end) in seconds.
    """
    n = min(len(x), int(sr * max_len))
    x = x[:n]
    win = int(sr * 0.05)
    env = np.array([np.sqrt(np.mean(x[i : i + win] ** 2)) for i in range(0, max(1, n - win), win)])
    if len(env) < 20:
        return x, None
    peak_at = int(np.argmax(env[: max(1, len(env) // 2)]))
    first = max(peak_at + 6, int(0.5 * sr / win))  # at least 0.3 s past the loudest moment, 0.5 s in
    last = len(env) - 2
    if last - first < 12:
        return x, None
    # The steadiest stretch of up to 2.5 s (least change in loudness).
    span = min(int(2.5 * sr / win), last - first)
    best, best_score = first, math.inf
    for s in range(first, last - span + 1):
        seg = env[s : s + span]
        score = float(np.std(seg) / (np.mean(seg) + 1e-9))
        if score < best_score:
            best, best_score = s, score
    s, e = best * win, (best + span) * win
    fade = min(int(0.25 * sr), (e - s) // 3, s)
    y = x[:e].copy()
    t = np.linspace(0, 1, fade)[:, None]
    y[e - fade : e] = x[e - fade : e] * np.cos(t * math.pi / 2) + x[s - fade : s] * np.sin(t * math.pi / 2)
    return y, (s / sr, e / sr)


def measure_pitch(x: np.ndarray, sr: int) -> float | None:
    """Fundamental (Hz) by harmonic product spectrum, from the steady part of the note."""
    m = x.mean(axis=1)
    seg = m[int(sr * 0.08) : int(sr * 1.2)]
    if len(seg) < sr * 0.2:
        seg = m[: int(sr * 1.2)]
        if len(seg) < sr * 0.12:
            return None
    seg = seg - seg.mean()
    size = 1 << 20
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), size))
    freqs = np.fft.rfftfreq(size, 1 / sr)
    hps = mag.copy()
    for h in (2, 3, 4):
        part = mag[::h]
        hps[: len(part)] *= part
    band = (freqs > 25) & (freqs < 4200)
    return float(freqs[band][np.argmax(hps[band])])


def peak_pitch(x: np.ndarray, sr: int) -> float | None:
    """The strongest frequency just after the strike (mallets, tines: the fundamental is loudest)."""
    m = x.mean(axis=1)
    seg = m[int(sr * 0.03) : int(sr * 0.6)]
    if len(seg) < sr * 0.1:
        return None
    size = 1 << 19
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), size))
    freqs = np.fft.rfftfreq(size, 1 / sr)
    band = (freqs > 40) & (freqs < 9000)
    return float(freqs[band][np.argmax(mag[band])])


def rms(x: np.ndarray, sr: int, seconds: float) -> float:
    seg = x[: int(sr * seconds)]
    return float(np.sqrt(np.mean(seg**2))) if len(seg) else 0.0


def write(x: np.ndarray, sr: int, rel: str, mono: bool) -> None:
    dest = OUT / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = x.mean(axis=1, keepdims=True) if mono else x
    sf.write(str(dest), np.clip(data, -1, 1), sr, format="MP3", bitrate_mode="VARIABLE", compression_level=0.5)


# ---------------------------------------------------------------- sample sets


@dataclass
class Src:
    """Files in a repo: a regex on the full path with groups note (pitched), layer and mic (optional)."""

    repo: str
    regex: str
    gain: float = 1.0
    #: Only notes named in this range (MIDI by name, C4 = 60), for libraries that overlap.
    lo: int = 0
    hi: int = 127


@dataclass
class Pitched:
    name: str
    srcs: list[Src]
    #: Layer values soft to loud, ('pick', n) for n spread out, or None for one layer.
    layers: list[str] | tuple | None = None
    #: Takes kept per note and layer.
    takes: int = 1
    #: Keep a note only this many semitones above the last one kept.
    every: int = 1
    lo: int = 0
    hi: int = 127
    max_len: float = 3.0
    fade: float = 0.4
    loop: bool = False
    #: Semitones to add to the names; None = work it out by measuring the pitch.
    octave: int | None = None
    #: Mics: mic name -> gain, mixed into one sound (the regex needs a mic group).
    mics: dict[str, float] | None = None
    #: Normalise together with these sets, so their loudness stays comparable.
    group: str | None = None
    #: Measure the tuning (off for noises).
    tune: bool = True
    trim_threshold: float = 0.02
    #: How to measure pitch: "hps" (harmonics; strings, voices, winds) or "peak" (strongest
    #: frequency; bells and bars, whose overtones aren't harmonics).
    method: str = "hps"


@dataclass
class Hits:
    kit: str
    kind: str
    srcs: list[Src]
    layers: list[str] | tuple | None = None
    takes: int = 4
    max_len: float = 1.0
    mics: dict[str, float] | None = None
    #: Drums that should stay comparable in loudness (e.g. hand drums) share a group.
    group: str | None = None
    trim_threshold: float = 0.01


def vd(mic_inst: str, art: str) -> str:
    return rf"Samples/(?P<mic>\w+)/{mic_inst}/(?P=mic)_{mic_inst}_{art}_vl(?P<layer>\d+)(_rr(?P<rr>\d))?\.flac$"


# Mic blends for the studio kit (from the old builder: the whole kit in a room).
KICK_MICS = {"kickmic": 1.0, "oh": 0.35, "room": 0.3}
SNARE_MICS = {"snaremic": 1.0, "oh": 0.5, "room": 0.35}
OH_MICS = {"oh": 1.0, "room": 0.3}
HAT_MICS = {"oh": 1.0, "snaremic": 0.2, "room": 0.25}
TOM_MICS = {"oh": 1.0, "mid": 0.6, "room": 0.35}
LOFI_MICS = {"lofi": 1.0}

HITS: list[Hits] = [
    # Studio kit (Virtuosity): the rock / pop / funk / country kit.
    Hits("studio", "kick", [Src("vd", vd("kick", "snoff"))], ("pick", 4), 2, 1.0, KICK_MICS),
    Hits("studio", "snare", [Src("vd", vd("snare", "center"))], ("pick", 5), 2, 1.1, SNARE_MICS),
    Hits("studio", "rimshot", [Src("vd", vd("snare", "rimshot"))], ("pick", 3), 2, 1.1, SNARE_MICS),
    Hits("studio", "cross", [Src("vd", vd("snare", "crossstick"))], ("pick", 2), 3, 0.5, SNARE_MICS),
    Hits("studio", "hat", [Src("vd", vd("hh", "closed"))], ("pick", 4), 3, 0.6, HAT_MICS),
    Hits("studio", "open", [Src("vd", vd("hh", "open"))], ("pick", 3), 2, 1.8, HAT_MICS),
    Hits("studio", "pedal", [Src("vd", vd("hh", "pedal"))], ("pick", 2), 2, 0.5, HAT_MICS),
    Hits("studio", "ride", [Src("vd", vd("ride", "ride"))], ("pick", 3), 3, 3.0, OH_MICS),
    Hits("studio", "bell", [Src("vd", vd("ride", "bell"))], ("pick", 2), 2, 2.5, OH_MICS),
    Hits("studio", "crash", [Src("vd", vd("crash", "crash"))], ("pick", 3), 2, 3.8, OH_MICS),
    Hits("studio", "tomHi", [Src("vd", vd("htom", "center"))], ("pick", 3), 1, 1.4, TOM_MICS),
    Hits("studio", "tomLo", [Src("vd", vd("ltom", "center"))], ("pick", 3), 1, 1.6, TOM_MICS),
    # The same kit through the lo-fi mic (hip-hop).
    Hits("lofi", "kick", [Src("vd", vd("kick", "snoff"))], ("pick", 3), 2, 1.0, {"lofi": 1.0, "kickmic": 0.6}),
    Hits("lofi", "snare", [Src("vd", vd("snare", "center"))], ("pick", 4), 2, 1.1, {"lofi": 1.0, "snaremic": 0.4}),
    Hits("lofi", "cross", [Src("vd", vd("snare", "crossstick"))], ("pick", 2), 2, 0.5, LOFI_MICS),
    Hits("lofi", "hat", [Src("vd", vd("hh", "closed"))], ("pick", 3), 2, 0.6, LOFI_MICS),
    Hits("lofi", "open", [Src("vd", vd("hh", "open"))], ("pick", 2), 2, 1.8, LOFI_MICS),
    # Brushes (Swirly Drums): jazz, ballads, soft moments. The kick comes from the studio kit.
    Hits("brush", "snare", [Src("swirly", r"Samples/snare_main/snare_hit_vl(?P<layer>\d+)_rr\d_(?P<mic>top|btm)\.wav$")],
         ("pick", 4), 3, 1.2, {"top": 1.0, "btm": 0.45}),
    Hits("brush", "stir", [Src("swirly", r"Samples/snare_stir/stir_dl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 4, 1.6),
    Hits("brush", "rimshot", [Src("swirly", r"Samples/snare_edge/snare_edge_vl(?P<layer>\d+)_rr\d_(?P<mic>top|btm)\.wav$")],
         ("pick", 3), 2, 1.0, {"top": 1.0, "btm": 0.45}),
    Hits("brush", "hat", [Src("swirly", r"Samples/hat_closed/hh_closed_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 3), 3, 0.7),
    Hits("brush", "pedal", [Src("swirly", r"Samples/hat_foot/hh_foot_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 3, 0.6),
    Hits("brush", "open", [Src("swirly", r"Samples/hat_open/hh_open_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 2, 1.8),
    Hits("brush", "ride", [Src("swirly", r"Samples/ride/ride_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 3), 3, 3.0),
    Hits("brush", "crash", [Src("swirly", r"Samples/crash/crash_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 2, 3.5),
    Hits("brush", "tomLo", [Src("swirly", r"Samples/tom_floor/tom_floor_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 2, 1.5),
    Hits("brush", "tomHi", [Src("swirly", r"Samples/tom_mhi/tom_mhi_vl(?P<layer>\d+)_rr\d\.wav$")], ("pick", 2), 2, 1.3),
    # Percussion: everything that isn't the drum kit.
    Hits("perc", "tambourine", [Src("vcsl", r"Tambourine [12]/Tamb[12]_Hit_v(?P<layer>\d)_rr\d_Mid\.wav$")], ["1", "2"], 4, 1.0),
    Hits("perc", "tambourineShake", [Src("vcsl", r"Tambourine 1/Tamb1_Roll_v\d_rr\d_Mid\.wav$")], None, 2, 1.2),
    Hits("perc", "shaker", [Src("vcsl", r"Shaker, Small/Mid_ShakerDouble_Down_rr\d\.wav$")], None, 2, 0.4),
    Hits("perc", "shakerUp", [Src("vcsl", r"Shaker, Small/Mid_ShakerDouble_Up_rr\d\.wav$")], None, 2, 0.4),
    Hits("perc", "cowbell", [Src("vcsl", r"Cowbells/Cowbell1_Hit_v(?P<layer>\d)_rr1_Mid\.wav$")], ["2", "3", "4"], 1, 1.2),
    Hits("perc", "conga", [Src("vcsl", r"Conga/Conga_HitN_v(?P<layer>\d)_rr\d_Sum\.wav$")], ["1", "2", "3"], 2, 1.0, group="hand"),
    Hits("perc", "congaHi", [Src("vcsl", r"Conga/Quinto_HitN_v(?P<layer>\d)_rr\d_Sum\.wav$")], ["1", "2", "3"], 2, 1.0, group="hand"),
    Hits("perc", "congaLo", [Src("vcsl", r"Conga/Tumba_HitN_v(?P<layer>\d)_rr\d_Sum\.wav$")], ["2", "3", "4"], 2, 1.2, group="hand"),
    Hits("perc", "congaMute", [Src("vcsl", r"Conga/Conga_HitFM_v(?P<layer>\d)_rr\d_Sum\.wav$")], ["1", "2"], 2, 0.6, group="hand"),
    Hits("perc", "bongoHi", [Src("vcsl", r"Bongos/BongoH_Hit1_v(?P<layer>\d)_rr\d_Mid\.wav$")], ["1", "2", "3"], 2, 0.8, group="hand"),
    Hits("perc", "bongoLo", [Src("vcsl", r"Bongos/BongoL_Hit1_v(?P<layer>\d)_rr\d_Mid\.wav$")], ["1", "2", "3"], 2, 0.9, group="hand"),
    Hits("perc", "cajon1", [Src("vcsl", r"Cajon/Cajon_hit1_(?P<layer>mp|f|fff)_rr\d\.wav$")], ["mp", "f", "fff"], 2, 0.9, group="cajon"),
    Hits("perc", "cajon2", [Src("vcsl", r"Cajon/Cajon_hit2_(?P<layer>pp|mp|f)_rr\d\.wav$")], ["pp", "mp", "f"], 2, 0.9, group="cajon"),
    Hits("perc", "cajon3", [Src("vcsl", r"Cajon/Cajon_hit3_(?P<layer>p|mp|f)_rr\d\.wav$")], ["p", "mp", "f"], 2, 0.9, group="cajon"),
    Hits("perc", "woodblock", [Src("vcsl", r"Woodblock/wood_click_(?P<layer>pp|mp|f|ff)(_rr\d)?\.wav$")], ["pp", "mp", "f", "ff"], 3, 0.5),
    Hits("perc", "claves", [Src("vcsl", r"Claves/Claves1_Hit_v(?P<layer>\d)_rr1_Mid\.wav$")], ["1", "2", "3"], 1, 0.6),
    Hits("perc", "triangle", [Src("vcsl", r"Triangles/Triangle1_Hit_v(?P<layer>\d)_rr\d_Mid\.wav$")], ["1", "2"], 2, 3.0),
    Hits("perc", "triangleMute", [Src("vcsl", r"Triangles/Triangle1_HitM_v1_rr\d_Mid\.wav$")], None, 2, 0.4),
    Hits("perc", "guiro", [Src("vcsl", r"Guiro/Guiro_Hit_rr\d_Mid\.wav$")], None, 3, 0.8),
    Hits("perc", "sleighbells", [Src("vcsl", r"Sleigh Bells/Sleighbells_Hit_rr\d_Mid\.wav$")], None, 3, 1.5),
    Hits("perc", "agogoHi", [Src("vcsl", r"Agogo Bells/Agogo_High_v(?P<layer>\d)_rr1_Mid\.wav$")], ["1", "2", "3"], 1, 1.2),
    Hits("perc", "agogoLo", [Src("vcsl", r"Agogo Bells/Agogo_Low_v(?P<layer>\d)_rr1_Mid\.wav$")], ["1", "2", "3"], 1, 1.2),
    Hits("perc", "clap", [Src("body", r"Samples/body/handclap_vl(?P<layer>\d)_rr\d\.wav$")], ["1", "2"], 6, 0.6, group="body"),
    Hits("perc", "clap2", [Src("vcsl", r"Claps/Clap_rr\d\.wav$")], None, 6, 0.6, group="body"),
    Hits("perc", "snap", [Src("body", r"Samples/body/snap_[lr]_rr\d\.wav$")], None, 8, 0.5, group="body"),
    Hits("perc", "stomp", [Src("body", r"Samples/body/stomp_[lr]_vl(?P<layer>\d)_rr\d\.wav$")], ["1", "2"], 6, 0.8, group="body"),
    Hits("perc", "whistle", [Src("vcsl", r"Train Whistle, Toy/Main_TrainLow_Med-001\.wav$")], None, 1, 2.0),
    Hits("perc", "slapstick", [Src("vcsl", r"Slapstick/slapstick_rr\d\.wav$")], None, 2, 0.8),
]


VSCO_STRINGS = [
    Src("vsco", r"Strings/Cello Section/susvib/susvib_(?P<note>C1|E1|G1|B1|D2|F2)_v1_1\.wav$"),
    Src("vsco", r"Strings/Viola Section/susvib/ViolaEns_susvib_(?P<note>G2|B2|D3|F3)_v1_1\.wav$"),
    Src("vsco", r"Strings/Violin Section/susVib/VlnEns_susVib_(?P<note>A3|C4|E4|G4|B4)_v1\.wav$"),
]

PITCHED: list[Pitched] = [
    # ---- guitars: two hollowbody electrics (to compare), with muted notes and string noises
    *[
        p
        for g in ("green", "black")
        for p in (
            Pitched(f"gtr-{g}", [Src("bng", rf"Samples/{g}/ord/twang_(?P<note>[a-g]b?\d)_(?P<layer>p|mf|f)_rr\d\.wav$")],
                    ["p", "mf", "f"], 2, every=2, max_len=4.0, fade=0.6, group=f"gtr-{g}"),
            Pitched(f"gtr-{g}-mute", [Src("bng", rf"Samples/{g}/stac/staccato_(?P<note>[a-g]b?\d)_rr\d\.wav$")],
                    None, 2, every=2, max_len=0.6, fade=0.15, group=f"gtr-{g}", octave=-12),
            Pitched(f"gtr-{g}-rel", [Src("bng", rf"Samples/{g}/rel/release_(?P<note>[a-g]b?\d)_rr\d\.wav$")],
                    None, 2, every=4, max_len=0.6, fade=0.2, group=f"gtr-{g}", octave=-12, tune=False),
        )
    ],
    Pitched("gtr-acoustic", [Src("shiny", r"Samples/acoustic/(?P<note>[a-g]b?\d)_vl(?P<layer>\d)_rr\d_1\.wav$")],
            ["1", "2", "3", "4"], 2, every=2, max_len=4.0, fade=0.6, group="gtr-acoustic"),
    Pitched("gtr-acoustic-rel", [Src("shiny", r"Samples/acoustic/(?P<note>[a-g]b?\d)_release_rr\d_1\.wav$")],
            None, 2, every=5, max_len=0.6, fade=0.2, group="gtr-acoustic", tune=False),
    # ---- basses
    Pitched("bass-growly", [Src("growly", r"sustain/(?P<note>[a-g]b?\d)_(?P<layer>p|f)_rr\d\.wav$")],
            ["p", "f"], 2, every=3, max_len=3.0, fade=0.4, group="bass-growly"),
    Pitched("bass-growly-mute", [Src("growly", r"staccato/(?P<note>[a-g]b?\d)_staccato_rr\d\.wav$")],
            None, 2, every=3, max_len=0.6, fade=0.15, group="bass-growly"),
    Pitched("bass-dark", [Src("bnb", r"Samples/darkblack/reg/darkblack_(?P<note>[a-g]b?\d)_(?P<layer>p|mp|mf|f)_rr\d\.wav$")],
            ["p", "mp", "mf", "f"], 2, every=3, max_len=3.0, fade=0.4, group="bass-dark"),
    Pitched("bass-dark-mute", [Src("bnb", r"Samples/darkblack/stac/darkblack_(?P<note>[a-g]b?\d)_stac_rr\d\.wav$")],
            None, 2, every=3, max_len=0.6, fade=0.15, group="bass-dark"),
    Pitched("bass-upright", [Src("smolken", r"pizz/pizz_(?P<note>[a-g]b?\d)_(?P<layer>p|m|f)[abcd]\.wav$")],
            ["p", "m", "f"], 2, every=3, max_len=2.5, fade=0.5),
    # ---- keys
    # Sampled every two semitones from the low A, which it names A-1.
    Pitched("upright", [Src("vcsl", r"Upright Piano, Knight/Sustains/Player_vl(?P<layer>[12])_rr1_(?P<note>[A-G]#?-?\d)\.wav$")],
            ["1", "2"], 1, every=4, lo=28, hi=100, max_len=5.0, fade=0.8, octave=12),
    Pitched("rhodes", [Src("rhodes", r"jRhodes3d-mono/A_\d+__(?P<note>[A-G]#?\d)_(?P<layer>\d)\.flac$")],
            ["5", "3", "1"], 1, every=1, max_len=5.0, fade=0.8, octave=0),
    Pitched("wurli", [Src("epianos", r"Wurlitzer EP200/.*?(?P<note>[a-g]b?\d)(?P<layer>pp|mp|f|ff)\.flac$")],
            ["pp", "mp", "f", "ff"], 1, every=1, max_len=4.0, fade=0.6),
    # ---- strings
    Pitched("strings", VSCO_STRINGS, None, 1, max_len=8.0, fade=1.0, loop=True, trim_threshold=0.05),
    Pitched("strings-pizz", [
        Src("vsco", r"Strings/Cello Section/pizzT/pizzT_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_RR\d\.wav$", hi=47),
        Src("vsco", r"Strings/Violin Section/Pizz/VlnEns_Pizz_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_rr\d\.wav$", lo=48),
    ], ["1", "2"], 2, every=1, max_len=1.5, fade=0.4),
    Pitched("strings-short", [
        Src("vsco", r"Strings/Cello Section/spic/spic_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_RR\d\.wav$", hi=47),
        Src("vsco", r"Strings/Violin Section/Spic/VlnEns_Spic_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_rr\d\.wav$", lo=48),
    ], ["1", "2"], 2, every=1, max_len=1.0, fade=0.3),
    # ---- horns
    Pitched("trumpet", [Src("vsco", r"Brass/Trumpet/sus/Sum_SHTrumpet_sus_(?P<note>[A-G]#?\d)_v(?P<layer>[13])_rr1\.wav$")],
            ["1", "3"], 1, every=1, max_len=6.0, fade=0.6, loop=True, group="trumpet"),
    Pitched("trumpet-short", [Src("vsco", r"Brass/Trumpet/stac/Sum_SHTrumpet_stac_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_rr\d\.wav$")],
            ["1", "2"], 2, every=1, max_len=1.0, fade=0.3, group="trumpet"),
    Pitched("trombone", [Src("vsco", r"Brass/Tenor Trombone/sus/tenortbn_sus_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_1\.wav$")],
            ["1", "2"], 1, every=1, max_len=6.0, fade=0.6, loop=True, group="trombone"),
    Pitched("trombone-short", [Src("vsco", r"Brass/Tenor Trombone/stac/tenortbn_stac_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_rr\d\.wav$")],
            ["1", "2"], 2, every=1, max_len=1.0, fade=0.3, group="trombone"),
    Pitched("sax", [Src("weresax", r"Samples/alto/(?P<note>[a-g]b?\d)_(?P<layer>p|f)_rr\d_cnd\.wav$")],
            ["p", "f"], 2, every=2, max_len=5.0, fade=0.5, loop=True),
    # ---- mallets and friends
    Pitched("glock", [Src("vcsl", r"/Glockenspiel/glock_(?P<layer>soft|medium|loud)_(?P<note>[A-G]#?\d)_0\d\.wav$")],
            ["soft", "medium", "loud"], 1, every=1, max_len=3.0, fade=0.8, method="peak"),
    Pitched("vibes", [Src("vcsl", r"Vibraphone/Soft Mallets/Vibes_soft_(?P<note>[A-G]#?\d)_v(?P<layer>[12])_rr\d_Main\.wav$")],
            ["1", "2"], 1, every=1, max_len=4.0, fade=1.0, method="peak"),
    Pitched("marimba", [Src("vcsl", r"Marimba/Marimba_hit_Outrigger_(?P<note>[A-G]#?\d)_(?P<layer>soft|med|loud)_01\.wav$")],
            ["soft", "med", "loud"], 1, every=1, max_len=2.5, fade=0.6, octave=12, method="peak"),
    Pitched("kalimba", [Src("vcsl", r"Kalimba, Kenya/Mbira6_Normal_MainSpirit_(?P<note>[A-G]#?\d)_k\d+_vl3_rr2\.wav$")],
            None, 1, every=1, max_len=3.0, fade=0.8, octave=12, method="peak"),
    Pitched("harmonica", [Src("vcsl", r"Harmonica-Hohner-Super64/Sustains/Normal/Hohner-Super64_Normal _(?P<note>[A-G]#?\d)\.wav$")],
            None, 1, every=1, max_len=5.0, fade=0.5, loop=True),
    # ---- singers: a sung "aah", held and short
    Pitched("aah", [Src("vocal", r"Samples/vowel_sustain/a/vowel_a_(?P<note>[a-g]b?\d)\.wav$")],
            None, 1, every=2, max_len=6.0, fade=0.6, loop=True, group="aah"),
    Pitched("aah-short", [Src("vocal", r"Samples/vowel_short/a/vowel_a_(?P<note>[a-g]b?\d)_short_rr\d\.wav$")],
            None, 2, every=2, max_len=0.8, fade=0.25, group="aah"),
]


# ---------------------------------------------------------------- choosing files


def matches(srcs: list[Src]) -> list[tuple[Src, str, dict]]:
    out = []
    for src in srcs:
        rx = re.compile(src.regex)
        for path in tree(src.repo):
            m = rx.search(path)
            if not m:
                continue
            note = m.groupdict().get("note")
            if note and not src.lo <= note_midi(note) <= src.hi:
                continue
            out.append((src, path, m.groupdict()))
    return out


def choose_layers(spec, found: set[str]) -> list[str | None]:
    if spec is None:
        return [None]
    if isinstance(spec, tuple) and spec[0] == "pick":
        values = sorted(found, key=lambda v: int(v) if v.isdigit() else v)
        n = min(spec[1], len(values))
        if n <= 1:
            return values[-1:]
        return [values[round(i * (len(values) - 1) / (n - 1))] for i in range(n)]
    return [v for v in spec if v in found]


def group_files(found: list[tuple[Src, str, dict]], mics: dict[str, float] | None) -> dict[tuple, list[list[tuple[str, str, float]]]]:
    """(note, layer) -> takes; each take is a list of (repo, path, gain) to mix (several mics)."""
    by_key: dict[tuple, dict[str, list[tuple[str, str, float]]]] = {}
    for src, path, g in found:
        note = g.get("note")
        layer = g.get("layer")
        mic = g.get("mic")
        if mics is not None and mic not in mics:
            continue
        # A take is everything but the mic in the file name.
        take_id = path.replace(f"/{mic}/", "/").replace(f"{mic}_", "").replace(f"_{mic}", "") if mic else path
        gain = src.gain * (mics[mic] if mics and mic else 1.0)
        by_key.setdefault((note, layer), {}).setdefault(take_id, []).append((src.repo, path, gain))
    return {k: [v[t] for t in sorted(v)] for k, v in by_key.items()}


def complete(take: list[tuple[str, str, float]], mics: dict[str, float] | None) -> bool:
    return mics is None or len(take) == len(mics)


# ---------------------------------------------------------------- building


def render(take: list[tuple[str, str, float]]) -> tuple[np.ndarray, int]:
    parts, sr = [], 44100
    for repo, path, gain in take:
        x, sr = load(fetch(repo, path))
        parts.append(stereo(x) * gain)
    return mix(parts), sr


def plan_hits(h: Hits) -> list[tuple[int, list[tuple[str, str, float]]]]:
    files = group_files(matches(h.srcs), h.mics)
    layers = choose_layers(h.layers, {k[1] for k in files if k[1] is not None})
    plan = []
    for li, layer in enumerate(layers):
        takes = [t for t in files.get((None, layer), []) if complete(t, h.mics)]
        for t in takes[: h.takes]:
            plan.append((li, t))
    if not plan:
        raise RuntimeError(f"{h.kit}/{h.kind}: no files matched")
    return plan


def plan_pitched(p: Pitched) -> list[tuple[int, int, list[tuple[str, str, float]]]]:
    files = group_files(matches(p.srcs), p.mics)
    layers = choose_layers(p.layers, {k[1] for k in files if k[1] is not None})
    names = {k[0] for k in files}
    midis = sorted({note_midi(n) for n in names})
    kept, last = [], -999
    for m in midis:
        if m - last >= p.every and p.lo <= m + (p.octave or 0) <= p.hi:
            kept.append(m)
            last = m
    plan = []
    for (note, layer), takes in files.items():
        if note_midi(note) not in kept or layer not in layers:
            continue
        for t in [t for t in takes if complete(t, p.mics)][: p.takes]:
            plan.append((note_midi(note), layers.index(layer), t))
    if not plan:
        raise RuntimeError(f"{p.name}: no files matched")
    return sorted(plan, key=lambda x: (x[0], x[1]))


def build_hits(group: list[Hits]) -> dict:
    """One or more drums normalised together. Returns kit -> kind -> layers of files."""
    rendered = []
    for h in group:
        for li, take in plan_hits(h):
            x, sr = render(take)
            rendered.append((h, li, trim(x, sr, h.max_len, min(0.3, h.max_len / 3), h.trim_threshold), sr))
    peak = max(np.abs(x).max() for _, _, x, _ in rendered)
    gain = 0.89 / peak if peak > 0 else 1.0
    out: dict = {}
    counters: dict[tuple, int] = {}
    for h, li, x, sr in rendered:
        layers = out.setdefault(h.kit, {}).setdefault(h.kind, {"files": [], "rms": 0.0})
        while len(layers["files"]) <= li:
            layers["files"].append([])
        k = (h.kit, h.kind, li)
        counters[k] = counters.get(k, 0) + 1
        rel = f"{h.kit}/{h.kind}-{li + 1}-{counters[k]}.mp3"
        write(x * gain, sr, rel, mono=False)
        layers["files"][li].append(rel)
    for h in group:
        top = [x * gain for hh, li, x, sr in rendered if hh is h and li == max(l for g, l, _, _ in rendered if g is h)]
        out[h.kit][h.kind]["rms"] = round(float(np.median([rms(x, 44100, 0.15) for x in top])), 5)
        files = out[h.kit][h.kind]["files"]
        print(f"  {h.kit:7} {h.kind:16} {len(files)} layers, {sum(len(f) for f in files)} files")
    return out


def build_pitched(group: list[Pitched]) -> dict:
    rendered = []  # (set, midi, layer, audio, sr, loop)
    for p in group:
        for midi, li, take in plan_pitched(p):
            x, sr = render(take)
            x = trim(x, sr, p.max_len + (0 if p.loop else 0), p.fade if not p.loop else 0.01, p.trim_threshold)
            loop = None
            if p.loop:
                x, loop = bake_loop(x, sr, p.max_len)
            rendered.append([p, midi, li, x, sr, loop])

    def pitch_of(p: Pitched, x: np.ndarray, sr: int) -> float | None:
        return peak_pitch(x, sr) if p.method == "peak" else measure_pitch(x, sr)

    # Octaves: names don't always use C4 = 60, so measure.
    for p in group:
        items = [r for r in rendered if r[0] is p]
        if p.octave is not None:
            shift = p.octave
        else:
            devs = []
            for _, midi, _, x, sr, _ in items:
                f0 = pitch_of(p, x, sr)
                if f0:
                    devs.append(69 + 12 * math.log2(f0 / 440) - midi)
            shift = int(12 * round(float(np.median(devs)) / 12)) if devs else 0
            print(f"  {p.name}: octave shift {shift:+d} (median deviation {np.median(devs) if devs else 0:+.2f})")
        for r in items:
            r[1] += shift

    peak = max(np.abs(r[3]).max() for r in rendered)
    gain = 0.89 / peak if peak > 0 else 1.0
    out = {}
    for p in group:
        items = [r for r in rendered if r[0] is p]
        layers = 1 + max(r[2] for r in items)
        samples, counters = [], {}
        for _, midi, li, x, sr, loop in items:
            cents = 0
            if p.tune:
                f0 = pitch_of(p, x, sr)
                if f0:
                    dev = 69 + 12 * math.log2(f0 / 440) - midi
                    fine = dev - 12 * round(dev / 12)
                    if abs(fine) < 0.45:
                        cents = round(fine * 100)
                    else:
                        print(f"  ? {p.name} {midi}: pitch reads {dev:+.2f} semitones off, leaving untuned")
            k = (midi, li)
            counters[k] = counters.get(k, 0) + 1
            rel = f"{p.name}/{midi}-{li + 1}-{counters[k]}.mp3"
            write(x * gain, sr, rel, mono=True)
            entry = {"f": rel, "m": midi, "l": li, "c": cents}
            if loop:
                entry["lp"] = [round(loop[0], 4), round(loop[1], 4)]
            samples.append(entry)
        top = [r[3] * gain for r in items if r[2] == layers - 1]
        level = round(float(np.median([rms(x, 44100, 0.6) for x in top])), 5)
        lo = min(s["m"] for s in samples)
        hi = max(s["m"] for s in samples)
        print(f"  {p.name:18} {len(samples):3} files, {layers} layers, MIDI {lo}-{hi}{', looped' if p.loop else ''}")
        out[p.name] = {"layers": layers, "rms": level, "samples": samples}
    return out


def grouped(items, key):
    groups: dict[str, list] = {}
    for it in items:
        groups.setdefault(key(it), []).append(it)
    return list(groups.values())


def prefetch(pool: ThreadPoolExecutor, hits: list[Hits], pitched: list[Pitched]) -> None:
    wanted = set()
    for h in hits:
        for _, take in plan_hits(h):
            wanted.update((repo, path) for repo, path, _ in take)
    for p in pitched:
        for _, _, take in plan_pitched(p):
            wanted.update((repo, path) for repo, path, _ in take)
    print(f"downloading {len(wanted)} recordings (already cached ones are skipped)")
    list(pool.map(lambda rp: fetch(*rp), sorted(wanted)))


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "manifest.json"
    old = json.loads(manifest_path.read_text(encoding="utf8")) if manifest_path.exists() else {"kits": {}, "sets": {}}
    hits = [h for h in HITS if not ONLY or h.kit in ONLY or f"{h.kit}/{h.kind}" in ONLY]
    pitched = [p for p in PITCHED if not ONLY or p.name in ONLY or (p.group or "") in ONLY]
    # Keep groups whole, so normalising stays consistent.
    groups_needed = {p.group for p in pitched if p.group}
    pitched = [p for p in PITCHED if p in pitched or (p.group and p.group in groups_needed)]
    hit_groups_needed = {h.group for h in hits if h.group}
    hits = [h for h in HITS if h in hits or (h.group and h.group in hit_groups_needed)]

    # A set whose files can't be found is left out (with a warning), not fatal.
    def ok(plan, item, label) -> bool:
        try:
            plan(item)
            return True
        except Exception as e:  # noqa: BLE001
            print(f"  ! skipping {label}: {e}")
            return False

    hits = [h for h in hits if ok(plan_hits, h, f"{h.kit}/{h.kind}")]
    pitched = [p for p in pitched if ok(plan_pitched, p, p.name)]
    with ThreadPoolExecutor(8) as pool:
        prefetch(pool, hits, pitched)

    kits = {} if not ONLY else old.get("kits", {})
    sets = {} if not ONLY else old.get("sets", {})
    if not ONLY and OUT.exists():
        for f in OUT.rglob("*.mp3"):
            f.unlink()
    # Rebuilding some sets: clear their old files first.
    for p in pitched:
        for f in (OUT / p.name).glob("*.mp3"):
            f.unlink()
    for h in hits:
        for f in (OUT / h.kit).glob(f"{h.kind}-*.mp3"):
            f.unlink()
    print("drums and percussion")
    for g in grouped(hits, lambda h: h.group or f"{h.kit}/{h.kind}"):
        for kit, kinds in build_hits(g).items():
            kits.setdefault(kit, {}).update(kinds)
    print("instruments")
    for g in grouped(pitched, lambda p: p.group or p.name):
        sets.update(build_pitched(g))
    manifest = {"version": 1, "kits": kits, "sets": sets}
    manifest_path.write_text(json.dumps(manifest, indent=1), encoding="utf8")
    total = sum(f.stat().st_size for f in OUT.rglob("*.mp3"))
    print(f"wrote {OUT} ({total / 1048576:.1f} MB)")


if __name__ == "__main__":
    main()
