"""
Build the jam band's recorded instruments from free sample libraries.

    python scripts/make_band_samples.py <cache-dir>

Downloads the chosen recordings from GitHub into <cache-dir> (kept, so re-runs
are quick), then trims, mixes and normalises them and writes
public/samples/band/<instrument>/*.mp3 plus public/samples/band/manifest.json.
Needs: pip install soundfile numpy

Sources (all free for any use):
  Drums      Virtuosity Drums, Versilian Studios & Karoryfer Samples (CC0)
             github.com/sfzinstruments/virtuosity_drums
  Bass       Growlybass, Karoryfer Samples (CC0)              sfzinstruments/karoryfer.growlybass
  Upright    D. Smolken double bass, pizzicato (CC0)          sfzinstruments/dsmolken.double-bass
  Guitar     Emilyguitar, Karoryfer Samples (CC0)             sfzinstruments/karoryfer.emilyguitar
  Acoustic   Shinyguitar (acoustic + archtop), Karoryfer (CC0) sfzinstruments/karoryfer.shinyguitar
  Rhodes     jRhodes3d by Jeff Learman (CC BY 4.0)            sfzinstruments/jlearman.jRhodes3d
  Strings    VSCO 2 Community Edition, Versilian Studios (CC0) github.com/sgossner/VSCO-2-CE
"""
import json
import math
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "samples" / "band"
CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else "band-sample-cache")

NOTE = {"c": 0, "db": 1, "d": 2, "eb": 3, "e": 4, "f": 5, "gb": 6, "g": 7, "ab": 8, "a": 9, "bb": 10, "b": 11}


def midi_of(name: str) -> int:
    """'eb3' / 'F#3' / 'Bb1' -> MIDI number with C4 = 60."""
    n = name.lower().replace("#", "s")
    letters = n.rstrip("0123456789")
    octave = int(n[len(letters):])
    letters = {"cs": "db", "ds": "eb", "fs": "gb", "gs": "ab", "as": "bb"}.get(letters, letters)
    return (octave + 1) * 12 + NOTE[letters]


def url(repo: str, path: str) -> str:
    owner = "sgossner" if repo == "VSCO-2-CE" else "sfzinstruments"
    return f"https://raw.githubusercontent.com/{owner}/{repo}/master/{urllib.parse.quote(path)}"


def fetch(repo: str, path: str) -> Path:
    dest = CACHE / repo / path
    if dest.exists() and dest.stat().st_size > 1000:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url(repo, path), timeout=60) as r:
                data = r.read()
            dest.write_bytes(data)
            return dest
        except Exception as e:  # noqa: BLE001 - retry any network error
            if attempt == 3:
                raise RuntimeError(f"download failed: {repo}/{path}: {e}") from e
    return dest


def load(p: Path) -> tuple[np.ndarray, int]:
    x, sr = sf.read(str(p), always_2d=True, dtype="float32")
    return x, sr


def stereo(x: np.ndarray) -> np.ndarray:
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x[:, :2]


def trim(x: np.ndarray, sr: int, max_len: float, fade: float, threshold: float = 0.02) -> np.ndarray:
    """Cut silence before the attack, shorten to max_len with a smooth fade-out."""
    level = np.abs(x).max(axis=1)
    peak = level.max()
    if peak <= 0:
        return x[: int(sr * 0.05)]
    start = int(np.argmax(level > peak * threshold))
    start = max(0, start - int(sr * 0.002))
    x = x[start: start + int(sr * max_len)].copy()
    # Drop a silent tail.
    above = np.nonzero(np.abs(x).max(axis=1) > peak * 0.001)[0]
    if len(above):
        x = x[: above[-1] + 1]
    n = min(len(x), int(sr * fade))
    if n > 0:
        x[-n:] *= (0.5 + 0.5 * np.cos(np.linspace(0, math.pi, n)))[:, None]
    return x


def measure_pitch(x: np.ndarray, sr: int) -> float | None:
    """Fundamental (Hz) by harmonic product spectrum, from the steady part of the note."""
    m = x.mean(axis=1)
    seg = m[int(sr * 0.15): int(sr * 1.2)]
    if len(seg) < sr * 0.3:
        return None
    seg = seg - seg.mean()
    size = 1 << 20
    mag = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), size))
    freqs = np.fft.rfftfreq(size, 1 / sr)
    hps = mag.copy()
    for h in (2, 3, 4):
        part = mag[::h]
        hps[: len(part)] *= part
    band = (freqs > 25) & (freqs < 1400)
    return float(freqs[band][np.argmax(hps[band])])


def cepstrum_pitch(x: np.ndarray, sr: int) -> float:
    """A second opinion: low strings have weak fundamentals that fool the spectrum method."""
    m = x.mean(axis=1)[int(sr * 0.1): int(sr * 1.5)]
    m = m - m.mean()
    spec = np.abs(np.fft.rfft(m * np.hanning(len(m)), 1 << 18))
    ceps = np.abs(np.fft.irfft(np.log(spec + 1e-9)))
    lo, hi = int(sr / 1400), int(sr / 25)
    return sr / (lo + int(np.argmax(ceps[lo:hi])))


def octave_ok(x: np.ndarray, sr: int, midi: int) -> bool:
    return abs(69 + 12 * math.log2(cepstrum_pitch(x, sr) / 440) - midi) < 0.7


def write(x: np.ndarray, sr: int, rel: str, mono: bool) -> None:
    dest = OUT / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = x.mean(axis=1, keepdims=True) if mono else x
    sf.write(str(dest), np.clip(data, -1, 1), sr, format="MP3", bitrate_mode="VARIABLE", compression_level=0.55)


# ---------------------------------------------------------------- drums

VD = "virtuosity_drums"
# Mic blend per drum, so every hit sounds like the whole kit recorded in a room.
MIX_ACOUSTIC = {
    "kick": [("kickmic", 1.0), ("oh", 0.35), ("room", 0.3)],
    "snare": [("snaremic", 1.0), ("oh", 0.5), ("room", 0.35)],
    "hh": [("oh", 1.0), ("snaremic", 0.2), ("room", 0.25)],
    "ride": [("oh", 1.0), ("room", 0.3)],
    "crash": [("oh", 1.0), ("room", 0.35)],
    "htom": [("oh", 1.0), ("mid", 0.6), ("room", 0.35)],
    "ltom": [("oh", 1.0), ("mid", 0.6), ("room", 0.35)],
}
# Hip-hop: the "lofi" mic, plus a little close mic for punch.
MIX_LOFI = {
    "kick": [("lofi", 1.0), ("kickmic", 0.6)],
    "snare": [("lofi", 1.0), ("snaremic", 0.4)],
    "hh": [("lofi", 1.0)],
}

# kind -> (instrument folder, articulation, layers [[vl, rr], ...] soft to loud, max seconds)
DRUMS = {
    "kick": ("kick", "snoff", [[(2, 1), (2, 2)], [(3, 1), (3, 2)], [(4, 1), (4, 2)]], 1.0),
    "snare": ("snare", "center", [[(7, None), (8, None)], [(16, None), (17, None)], [(25, None), (26, None)], [(33, None), (34, None)]], 1.1),
    "rimshot": ("snare", "rimshot", [[(7, None), (8, None)], [(11, None), (12, None)]], 1.1),
    "cross": ("snare", "crossstick", [[(9, None), (10, None)], [(15, None), (16, None)]], 0.5),
    "hat": ("hh", "closed", [[(1, 1), (1, 2)], [(2, 1), (2, 2)], [(3, 1), (3, 2)], [(4, 1), (4, 2)]], 0.6),
    "open": ("hh", "open", [[(2, 1), (2, 2)], [(4, 1), (4, 2)]], 1.8),
    "pedal": ("hh", "pedal", [[(2, 1), (2, 2)]], 0.5),
    "ride": ("ride", "ride", [[(1, 1), (1, 2)], [(2, 1), (2, 2)], [(3, 1), (3, 2)]], 3.0),
    "bell": ("ride", "bell", [[(2, 1)], [(3, 1)]], 2.5),
    "crash": ("crash", "crash", [[(2, 1), (2, 2)], [(3, 1), (3, 2)]], 3.8),
    "tomHi": ("htom", "center", [[(6, None)], [(12, None)]], 1.4),
    "tomLo": ("ltom", "center", [[(6, None)], [(12, None)]], 1.6),
}
LOFI = {"kick", "snare", "cross", "hat", "open"}


def drum_files(mic: str, inst: str, art: str, vl: int, rr: int | None) -> str:
    rr_part = f"_rr{rr}" if rr else ""
    return f"Samples/{mic}/{inst}/{mic}_{inst}_{art}_vl{vl}{rr_part}.flac"


def build_drums(pool: ThreadPoolExecutor) -> dict:
    kits: dict = {"acoustic": {}, "lofi": {}}
    jobs = []
    for kit, mixes in (("acoustic", MIX_ACOUSTIC), ("lofi", MIX_LOFI)):
        for kind, (inst, art, layers, max_len) in DRUMS.items():
            if kit == "lofi" and kind not in LOFI:
                continue
            mix = mixes[inst]
            jobs.append((kit, kind, inst, art, layers, max_len, mix))

    # Download everything first (in parallel).
    wanted = {
        drum_files(mic, inst, art, vl, rr)
        for (_, _, inst, art, layers, _, mix) in jobs
        for layer in layers
        for (vl, rr) in layer
        for (mic, _) in mix
    }
    list(pool.map(lambda p: fetch(VD, p), sorted(wanted)))

    for kit, kind, inst, art, layers, max_len, mix in jobs:
        rendered = []
        for li, layer in enumerate(layers):
            for ri, (vl, rr) in enumerate(layer):
                parts = []
                sr = 44100
                for mic, gain in mix:
                    x, sr = load(fetch(VD, drum_files(mic, inst, art, vl, rr)))
                    parts.append(stereo(x) * gain)
                n = max(len(p) for p in parts)
                mixed = sum(np.pad(p, ((0, n - len(p)), (0, 0))) for p in parts)
                rendered.append((li, ri, trim(mixed, sr, max_len, min(0.3, max_len / 3), threshold=0.01), sr))
        # One gain for the whole drum keeps the soft layers soft.
        peak = max(np.abs(x).max() for _, _, x, _ in rendered)
        gain = 0.89 / peak if peak > 0 else 1
        entry = [[] for _ in layers]
        for li, ri, x, sr in rendered:
            rel = f"drums/{kit}-{kind}-{li + 1}-{ri + 1}.mp3"
            write(x * gain, sr, rel, mono=False)
            entry[li].append(rel)
        kits[kit][kind] = entry
        print(f"drums {kit:8} {kind:8} {sum(len(e) for e in entry)} files")

    # Shaker from the percussion set (close + overhead mics).
    shaker = []
    files = [(v, r) for v in (1, 2) for r in (1, 2)]
    for v, r in files:
        for mic, label in (("close", "Close"), ("oh", "Overhead")):
            fetch(VD, f"Samples/perc/{mic}/cabasa/Cabasa1_Rub_v{v}_rr{r}_{label}.wav")
    rendered = []
    for v, r in files:
        a, sr = load(fetch(VD, f"Samples/perc/close/cabasa/Cabasa1_Rub_v{v}_rr{r}_Close.wav"))
        b, _ = load(fetch(VD, f"Samples/perc/oh/cabasa/Cabasa1_Rub_v{v}_rr{r}_Overhead.wav"))
        a, b = stereo(a), stereo(b) * 0.6
        n = max(len(a), len(b))
        rendered.append((v, r, trim(np.pad(a, ((0, n - len(a)), (0, 0))) + np.pad(b, ((0, n - len(b)), (0, 0))), sr, 0.5, 0.15, 0.01), sr))
    peak = max(np.abs(x).max() for *_, x, _ in rendered)
    entry = [[], []]
    for v, r, x, sr in rendered:
        rel = f"drums/acoustic-shaker-{v}-{r}.mp3"
        write(x * 0.7 / peak, sr, rel, mono=False)
        entry[v - 1].append(rel)
    kits["acoustic"]["shaker"] = entry
    print("drums acoustic shaker 4 files")
    return kits


# ---------------------------------------------------------------- pitched instruments

def pitched(repo: str, name: str, notes: list[tuple[str, int]], layers: list[str], path: str, max_len: float, fade: float) -> list[dict]:
    """notes: (sample name, MIDI) pairs; layers: velocity-layer ids, soft to loud; path: pattern with {n} and {l}."""
    sources = [(midi, li, path.format(n=n, l=l)) for (n, midi) in notes for li, l in enumerate(layers)]
    rendered = []
    for midi, li, src in sources:
        x, sr = load(fetch(repo, src))
        x = trim(stereo(x), sr, max_len, fade)
        rendered.append((midi, li, x, sr))
    peak = max(np.abs(x).max() for *_, x, _ in rendered)
    gain = 0.89 / peak
    out = []
    for midi, li, x, sr in rendered:
        f0 = measure_pitch(x, sr)
        cents = 0.0
        if f0:
            measured = 69 + 12 * math.log2(f0 / 440)
            dev = measured - midi
            octaves = round(dev / 12)
            if octaves and not octave_ok(x, sr, midi):
                print(f"  ! {name} sample for {midi} sounds an octave off ({measured:.1f}); check the naming")
            fine = dev - 12 * octaves
            if abs(fine) < 0.5:
                cents = round(fine * 100)
            else:
                print(f"  ? {name} {midi}: pitch reads {measured:.2f}, leaving untuned")
        rel = f"{name}/{midi}-{li + 1}.mp3"
        write(x * gain, sr, rel, mono=True)
        # Positive cents = sample is sharp, so playback must go down by that much.
        out.append({"file": rel, "midi": midi, "layer": li, "cents": cents})
    print(f"{name:10} {len(out)} files, layers {len(layers)}")
    return out


def thirds(names: list[str], offset: int = 0) -> list[tuple[str, int]]:
    return [(n, midi_of(n) + offset) for n in names]


def build_instruments(pool: ThreadPoolExecutor) -> dict:
    specs = {
        # Growlybass names notes an octave above where they sound (written pitch).
        "bass": ("karoryfer.growlybass", thirds(["e2", "gb2", "a2", "c3", "eb3", "gb3", "a3", "c4", "eb4", "gb4"], -12), ["p", "f"], "sustain/{n}_{l}_rr1.wav", 3.0, 0.4),
        "upright": ("dsmolken.double-bass", thirds(["eb1", "g1", "bb1", "d2", "f2", "a2", "c3", "e3", "g3"]), ["ma", "fa"], "pizz/pizz_{n}_{l}.wav", 2.5, 0.5),
        "guitar": ("karoryfer.emilyguitar", thirds(["e2", "gb2", "a2", "c3", "eb3", "gb3", "a3", "c4", "eb4", "gb4", "a4", "c5", "eb5"]), ["mp", "f"], "notes/{n}_{l}_rr1.wav", 3.0, 0.5),
        "acoustic": ("karoryfer.shinyguitar", thirds(["e2", "gb2", "a2", "c3", "eb3", "gb3", "a3", "c4", "eb4", "gb4", "a4", "c5", "eb5"]), ["vl2", "vl4"], "Samples/acoustic/{n}_{l}_rr1_1.wav", 3.0, 0.5),
        "archtop": ("karoryfer.shinyguitar", thirds(["e2", "a2", "c3", "eb3", "gb3", "a3", "c4", "eb4", "gb4", "a4", "c5", "eb5"]), ["vl3"], "Samples/electric/{n}_{l}_rr1_2.wav", 2.6, 0.5),
        "rhodes": ("jlearman.jRhodes3d", [(f"{m:03d}__{n}", m) for n, m in [("E2", 40), ("A2", 45), ("D3", 50), ("G3", 55), ("B3", 59), ("D4", 62), ("F4", 65), ("B4", 71), ("E5", 76), ("A5", 81)]], ["4", "2"], "jRhodes3d-mono/A_{n}_{l}.flac", 4.0, 0.8),
    }
    # Download in parallel first.
    list(pool.map(lambda s: fetch(s[0], s[1]), [(repo, path.format(n=n, l=l)) for (repo, notes, layers, path, *_ ) in specs.values() for (n, _) in notes for l in layers]))
    out = {name: {"layers": len(s[2]), "samples": pitched(s[0], name, s[1], s[2], s[3], s[4], s[5])} for name, s in specs.items()}

    # Strings: VSCO names notes an octave low (middle C = C3). Cellos low, violas middle, violins high.
    sections = [
        ("Strings/Cello Section/susvib/susvib_{n}_v1_1.wav", ["C1", "E1", "G1", "B1", "D2", "F2"]),
        ("Strings/Viola Section/susvib/ViolaEns_susvib_{n}_v1_1.wav", ["G2", "B2", "D3", "F3"]),
        ("Strings/Violin Section/susVib/VlnEns_susVib_{n}_v1.wav", ["A3", "C4", "E4", "G4", "B4"]),
    ]
    list(pool.map(lambda p: fetch("VSCO-2-CE", p), [path.format(n=n) for path, names in sections for n in names]))
    rendered = []
    for path, names in sections:
        for n in names:
            x, sr = load(fetch("VSCO-2-CE", path.format(n=n)))
            rendered.append((midi_of(n) + 12, trim(stereo(x), sr, 5.0, 1.0, threshold=0.05), sr))
    samples = []
    # Each section is balanced to the same loudness (they were recorded at different levels).
    for midi, x, sr in rendered:
        rms = float(np.sqrt(np.mean(x[: int(sr * 2)] ** 2)))
        y = x * (0.16 / rms if rms > 0 else 1)
        y *= min(1.0, 0.89 / np.abs(y).max())
        f0 = measure_pitch(y, sr)
        cents = 0
        if f0:
            dev = 69 + 12 * math.log2(f0 / 440) - midi
            fine = dev - 12 * round(dev / 12)
            if round(dev / 12) and not octave_ok(y, sr, midi):
                print(f"  ! strings {midi}: octave off ({dev:+.2f})")
            cents = round(fine * 100) if abs(fine) < 0.5 else 0
        rel = f"strings/{midi}-1.mp3"
        write(y, sr, rel, mono=True)
        samples.append({"file": rel, "midi": midi, "layer": 0, "cents": cents})
    print(f"strings    {len(samples)} files")
    out["strings"] = {"layers": 1, "samples": samples}
    return out


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    if OUT.exists():
        for f in OUT.rglob("*.mp3"):
            f.unlink()
    with ThreadPoolExecutor(8) as pool:
        drums = build_drums(pool)
        instruments = build_instruments(pool)
    manifest = {"drums": drums, "instruments": instruments}
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1), encoding="utf8")
    total = sum(f.stat().st_size for f in OUT.rglob("*.mp3"))
    print(f"wrote {OUT} ({total / 1048576:.1f} MB)")


if __name__ == "__main__":
    main()
