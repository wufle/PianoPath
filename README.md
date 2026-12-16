# PianoPath

A free, play-along piano course for complete beginners. Notes fall towards the keys, the music waits for you, and you earn stars as you go.

## What's in it

- **A course from zero**: black-key groups → finding C → finger numbers → C position songs → left hand → both hands → scales (thumb tuck, C/G major, A minor, hands together) → chords (C/F/G, major and minor, lazy chords, left-hand and broken chords) → bonus songs. 59 lessons, all public-domain music, mixing songs with rhythm and listening games.
- **Play-along**: falling notes show the note name and finger number, and the key to press glows.
  - 🐢 **Wait for me**: the music stops until you play the right note, so you go at your own pace (faster is fine too).
  - 🐇 **Keep time**: the music keeps going with a count-in and click, and notes are judged Perfect / Good / Missed.
  - Speed from 40% to 150%, practise **left / right / both** hands (the app plays the other hand), 👂 **Listen first**, note names on/off.
- **Help when stuck**: in Wait for me mode, after a few seconds (or two wrong keys) the app plays the note, makes the key bounce and says which finger to use.
- **Read aloud**: every card, prompt and hint is spoken in a warm, natural recorded voice, for children who can't read yet. Piano and voice volume sliders sit at the top of every screen.
- **Practise the tricky bit**: after a song, the app finds the bars with the most mistakes and loops just those, starting slowly and speeding up after each clean try.
- **Backing music**: automatic chords and a soft beat under every song (built from the song's key and tune).
- **Sheet music**: a scrolling staff above the falling notes. Note names switch off once a song has 3 stars, so reading takes over.
- **Rhythm games**: keep the beat, and copy rhythms (ta, ta-a, ti-ti) with a big tap pad. A 1-2-3-4 counter runs during songs.
- **Fun mode** (on by default, off in Settings): slang praise ("You ate that!"), jokes on the home screen and after songs, and streak shout-outs.
- **Beat styles**: Classic, Pop, Hip-hop or Dance backing for any 4-beat song.
- **Fresh Tracks**: original songs written for PianoPath (Pizza Party, Slime Time, Rocket Launch, Boss Level, Dino Stomp, Victory Dance).
- **Voices**: Heart, Bella, Nicole, or MC Keys (a hype rapper) in Settings.
- **Listening games**: "Higher or lower?" and "Copy me" (hear a short tune, play it back).
- **First-time setup**: checks sound, connects the keyboard or microphone with a live test, and shows how to sit.
- **Stars and unlocking**: 1–3 stars per lesson; the next lesson opens once you have a star. Day streaks.
- **Players**: a profile for each learner, with their own stars. Saved in the browser and copied to `saves/pianopath.json` on this computer (daily backups in `saves/backups`), so progress survives cleared browser data or a different browser.
- **Free play**: just play, with each note shown as a coloured bubble.
- **Jam with the band**: pick a style (pop, rock, blues, funk, reggae, hip-hop, dance, jazz, country, ballad) and a band (drums, bass, guitar, keys, strings), then just play. The band listens, works out the key, and joins in with recorded instruments. It plays gentler or bigger with you, has verses, choruses and fills, and finishes on a last chord when you press Stop. Or lead it: low notes with the left hand pick the chord. Keys that always sound good glow green.

## Ways to play

| Input | Works in | Notes |
| --- | --- | --- |
| USB MIDI keyboard / digital piano | Chrome or Edge on a computer, Chrome on Android | Best option. Plug in and go. |
| Microphone (acoustic piano) | Any modern browser | Turn on in Settings. One note at a time, so melodies only. |
| On-screen keys | Everywhere, including iPad | Tap or click; multi-touch works. |
| Computer keyboard | Desktop | `Z X C V B N M` = white keys from C, `S D G H J` = black keys; `Q W E R T Y U I` = the octave above. |

## Getting started

```sh
npm install
npm run dev     # open the printed localhost URL
npm test        # unit tests
npm run build   # production build in dist/
```

## Adding songs

Songs live in `src/content/songs.ts` as short text, one string per hand:

```ts
{
  id: 'hot-cross-buns',
  title: 'Hot Cross Buns',
  bpm: 80,
  parts: [{ hand: 'R', position: 'C4', notes: 'E D C- | E D C- | C/ C/ C/ C/ D/ D/ D/ D/ | E D C-' }],
}
```

- A note is a letter (`C`, `F#`, `Bb`) with an optional octave (`C5`). Middle C is `C4`. The right hand defaults to octave 4 and the left to octave 3.
- Note lengths: a bare note is 1 beat. Each `-` adds a beat (`C---` = 4 beats), `/` halves it (`C/` = ½ beat) and `.` makes it dotted (`C.` = 1½ beats). `r` is a rest. `|` bar lines are optional.
- `position: 'C4'` puts the right thumb (or left little finger) on C4, and finger numbers are worked out from there. You can set a finger yourself with `A@5`.
- Join notes with `+` to play them together as a chord: `C+E+G-` (the length goes on the last note; fingers on each, `C@1+E@3+G@5`).
- Both hands must add up to the same length. The tests check this.

Then add a lesson that uses the song in `src/content/course.ts`.

## Changing what the app says

Spoken phrases are recorded ahead of time (`public/voice/`) so the voice sounds natural on every device. After changing lesson text, re-record (only new phrases are generated):

```sh
npx tsx scripts/list-phrases.ts voice-phrases.json
python scripts/make_voice.py voice-phrases.json public/voice/heart <model-dir> af_heart
python scripts/make_voice.py voice-phrases.json public/voice/bella <model-dir> af_bella
python scripts/make_voice.py voice-phrases.json public/voice/nicole <model-dir> af_nicole
```

See the top of `scripts/make_voice.py` for the model files. `npm test` fails if a phrase has no recording. Phrases without one (like titles of imported songs) use the device's own voice.

## Credits

- Grand piano sound: [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) by Alexander Holm, licensed [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/). MP3 versions from the Tone.js project, in `public/samples/piano/`.
- Jam band recordings, in `public/samples/band/` (built by `scripts/make_band_samples.py`, which downloads, trims and mixes them):
  - Rhodes: [jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) by Jeff Learman, licensed [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  - Drums and shaker: [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples (CC0).
  - Bass guitar: [Growlybass](https://github.com/sfzinstruments/karoryfer.growlybass); electric guitar: [Emilyguitar](https://github.com/sfzinstruments/karoryfer.emilyguitar); acoustic and archtop guitar: [Shinyguitar](https://github.com/sfzinstruments/karoryfer.shinyguitar), all by Karoryfer Samples (CC0).
  - Double bass: [D. Smolken's double bass](https://github.com/sfzinstruments/dsmolken.double-bass) (CC0).
  - Strings: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0).
- New jam band recordings (being built; try them in Settings, Band sound check), in `public/samples/jam/` (built by `scripts/make_jam_samples.py`, which downloads, trims, loops, tunes and levels them):
  - Electric piano: [Wurlitzer EP200](https://github.com/sfzinstruments/GregSullivan.E-Pianos) by Greg Sullivan, licensed [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/); Rhodes: jRhodes3d by Jeff Learman (CC-BY 4.0, above).
  - Drums: Virtuosity Drums (above) and [Swirly Drums](https://github.com/sfzinstruments/karoryfer.swirly-drums) (brushes) by Karoryfer Samples; [body percussion](https://github.com/sfzinstruments/body_percussion) (claps, snaps, stomps) (all CC0).
  - Percussion, upright piano, glockenspiel, vibraphone, marimba, kalimba and harmonica: [VCSL](https://github.com/sgossner/VCSL) by Versilian Studios (CC0).
  - Strings, trumpet and trombone: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0).
  - Guitars: [Black and Green Guitars](https://github.com/sfzinstruments/karoryfer.black-and-green-guitars) and Shinyguitar; basses: Growlybass and [Black and Blue Basses](https://github.com/sfzinstruments/karoryfer.black-and-blue-basses); saxophone: [Weresax](https://github.com/sfzinstruments/karoryfer.weresax), all by Karoryfer Samples; double bass by D. Smolken (all CC0).
  - Singers: the [legato vocal tutorial](https://github.com/sfzinstruments/legato_vocal_tutorial) recordings (CC0).
- Jam background places and crowd reactions, in `public/samples/ambience/` (built by `scripts/make_ambience.py`, which checks each is CC0, downloads, loops and levels them), all from [Freesound](https://freesound.org) and [CC0](https://creativecommons.org/publicdomain/zero/1.0/):
  - Restaurant: [Restaurant Atmosphere (crowded)](https://freesound.org/s/422097/) by felix.blume; pub: [Pub in Cambridge](https://freesound.org/s/376456/) by domasmo; stadium: [crowd at a Feyenoord game](https://freesound.org/s/39733/) by huubjeroen; beach: [Ocean Waves](https://freesound.org/s/531015/) by Noted451; campfire: [campfire in a forest at night](https://freesound.org/s/248303/) by Duophonic.
  - Applause and cheers: [Small applause](https://freesound.org/s/462362/) by Breviceps, [Applause, small audience](https://freesound.org/s/500977/) by nervousneal, [Small crowd cheering](https://freesound.org/s/400590/) by misjoc, [Crowd Yay Applause](https://freesound.org/s/139973/) by jessepash, [RoaringCrowd](https://freesound.org/s/130568/) by benfree, [Crowd Cheer](https://freesound.org/s/397434/) by FoolBoyMedia.
- Voice: recorded with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), voices "af_heart", "af_bella" and "af_nicole" (chosen in Settings).
