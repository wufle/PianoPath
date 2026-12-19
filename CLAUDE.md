# PianoPath

Free play-along piano course for beginners (built for a child learning from scratch). Sister project to `../Chordfinder`, and the synth and keyboard layout were copied from there.

## Stack

- Vite + React + TypeScript (strict), Vitest, no backend. Progress lives in localStorage (`pianopath.*` keys), mirrored by `src/saveSync.ts` to `saves/pianopath.json` through a small `/api/save` middleware in `vite.config.ts` (newer copy wins on start; no-op without the dev/preview server).
- Settings are per player: use `usePlayerState(name, …)` in components (or `usePlayerSetting(playerId, …)` in App/hooks). They live at `pianopath.player.<id>.<name>`, fall back to the old shared `pianopath.<name>`, and are removed with the player. Only progress, `setupDone` and `mySongs` are shared.
- Input: Web MIDI, microphone pitch detection, on-screen keys and computer keys all feed `src/input/bus.ts`.
- Sound: `src/audio/synth.ts`. Grand piano = Salamander samples in `public/samples/piano/` (CC-BY 3.0, credited in Settings and README), pitch-shifted from the nearest sample, plus a generated room reverb. Other voices are Web Audio synths.

## Layout

- `src/music/`: pure logic with tests. `song.ts` (text song format, fingering, `C+E+G` chords), `engine.ts` (wait/timed play-along, scoring), `notes.ts`, `keyboardLayout.ts`.
- `src/input/pitch.ts`: McLeod pitch detection + `NoteTracker` (tested with synthetic tones).
- `src/music/midiImport.ts`: Standard MIDI File reader + conversion to play-along songs ("My songs", stored in localStorage `pianopath.mySongs`).
- Make your own song: Free play's Record button (`components/FreePlay.tsx`, optional click from `src/audio/metronome.ts`) feeds `src/music/recording.ts` (`NoteRecorder`; without the click the beat is guessed and followed as it drifts by `trackBeats`; half-beat grid, small gaps filled; `recordingToSong` goes through `midiToSong`). Saved to My songs with `madeBy`.
- Jam mode, music logic in `src/music/band/` (all tested): `chords.ts` (chords, Roman numerals, `recognizeChord`, `safeNotes`), `key.ts` (`KeyTracker`/`KeyFollower`), `listener.ts` (the player's notes in band beats; tune vs left-hand chord/bass notes), `harmonyStyles.ts` (each style's chord habits and patterns), `harmonizer.ts` ("Follow me": carries the chord over the bar line as `tentative`, settles once the bar's first notes sound, changes again only for a clear clash; left-hand chords at once; open chords until the key is known; white keys only = C major or A minor. "The band picks": the style's patterns), `simulate.ts` (plays the course songs into it live and scores clashes; the tests compare it with a fixed loop and with chords chosen knowing the whole tune), `styles.ts` (ten styles as data: 16-step patterns per part, grooves, fills, feel, default instruments; `PLAY_STYLES` per band member), `arranger.ts` (what each member plays per step: voicings and voice leading, walking bass, waits while `tentative`, plays less when the player is busy, "Answer me" phrases when they stop, `EnergyMeter`, endings), `voicing.ts`, `tempo.ts` (tap tempo).
- Jam sound in `src/audio/jam/`: `instruments.ts` (every sound as data; `level` trims were measured in the browser so each instrument is equally loud), `sound.ts` (`JamSound`: recorded notes with layers, round robin, loops, string noises; synth organ/pads/basses/choir/drum machine; amps, Leslie, tremolo, echo, reverb, ducking; `meter()` for measuring), `samples.ts` + `sampleMath.ts` (loading `public/samples/jam/`, built by `scripts/make_jam_samples.py`, sources credited in Settings/README), `jamBand.ts` (`JamBand`: audio-clock scheduling with lookahead, swing/feel, count-in, energy, endings, `PART_LEVEL` mix under the player's piano, `liveGainFor` for the "You" slider; marks band notes with `markAppSounding`), `demos.ts` (sound check phrases). Band voices (count-in calls, shouts) are on hold until the family decides where they come from.
- Jam screen: `components/Jam.tsx` (settings per player as `jamBand`, background place, recording, keyboard with green safe keys), `jam/JamStage.tsx` (style, key, speed with Tap, chord, chord strip, band member tiles with power buttons), `jam/JamPanel.tsx` (Style / Band / Place / Recordings tabs). `components/SoundCheck.tsx` (Settings, For grown-ups) plays each instrument alone and saves Keep/Drop marks in `pianopath.soundcheck`. `src/audio/recorder.ts` records the final mix with MediaRecorder; recordings last for the visit, Save downloads.
- Jam venues (background sounds): real CC0 recordings from Freesound in `public/samples/ambience/` (built by `scripts/make_ambience.py`: checks CC0, picks the steadiest stretch, seamless loop, levels; credited in Settings/README), looped, with recorded cheers/applause per venue (`Venue.recordings`). If they can't load, the made-up fallback is used: `src/music/ambience.ts` holds the venues as data and the seeded plans (made-up speech syllables, laughs, "woo"s, applause, waves, crowd reactions to start/big/end; tested). `src/audio/ambience.ts` synthesises them (no recordings): two looping beds of different lengths rendered in an OfflineAudioContext with a crossfaded seam, a bank of one-shots (clinks, laughs, whistles) sprinkled at random, and reactions pre-rendered so they're ready. Goes into the main mix (so it's in recordings); whistles call `markAppSounding` for the mic.
- `src/music/practice.ts` (bars, trouble spots, slicing), `harmony.ts` (key detection, one chord per bar, backing events; songs can set `key` when ambiguous), `rhythm.ts` (pattern format + tap judging), `ear.ts` (listening games).
- `src/audio/phrases.ts`: every spoken sentence (`say.*`) plus `allPhrases()`. `src/audio/speech.ts` plays the recorded clip from `public/voice/<narrator>/<key>.mp3` (Kokoro af_heart/af_bella/af_nicole, picked in Settings, made by `scripts/make_voice.py`) or falls back to the device voice. Never put spoken text inline in components; add it to `say` and re-record.
- `src/components/staff.ts`: canvas staff renderer (treble/bass/grand); `Games.tsx` (rhythm + ear steps); `Setup.tsx` (first-run check).
- Passing: a lesson needs `PASS_STARS` (2, `progress.ts`) to open the next one; a song step in a lesson below that shows "Try again" instead of Next (off when a grown-up has opened every lesson). Wait-mode wrong keys cost `WAIT_WRONG_COST` (engine.ts).
- `src/content/`: `songs.ts` (public-domain only) and `course.ts` (units → lessons → steps: cards / find / play; find prompts with `chord: true` accept the notes together or one at a time, and the mic counts any chord note for the whole chord).
- `src/components/`: `PlayAlong.tsx` (rAF loop driving the engine + canvas `waterfall.ts`), `Steps.tsx` (cards and find games), `Home`, `Profiles`, `Settings`, `FreePlay`, `Jam`.

## How to work

- Keep music logic in plain TS under `src/music/` with unit tests. Components stay thin.
- Language is for children: short sentences, encouraging, no jargon without explanation.
- Every input path must keep working: MIDI, mic, touch, computer keys.
- Fun mode (`setFunMode`) swaps praise/feedback for teen-safe slang; instructions stay plain. MC Keys voice = Kokoro am_fenrir with ad-libs added by `mc_style()` in make_voice.py.
- Only public-domain or original songs in `songs.ts`. Copyrighted songs (TV themes, pop) come in through MIDI import of files the family owns; never transcribe them into the repo.
- Visual style: no emoji as UI icons (use `components/Icon.tsx`), avatars are `components/Avatar.tsx` characters, lesson tiles show `LessonArt` drawn from the lesson's own notes. Fonts: Bricolage Grotesque (display) + Figtree. Ink (#1B1F3B) primary buttons; one colour per unit from the active skin. Skins live in `src/themes.ts` (CSS variables + unit colours, stored per player); never hard-code page colours in CSS, use the variables. Hand colours (blue right, orange left) are the same in every skin.

## Commands

- `npm run dev`, `npm test`, `npm run build`
