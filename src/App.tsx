import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AppContext, type AppContextValue } from './AppContext';
import {
  isNarrator,
  setNarrator as applyNarrator,
  setSpeechEnabled,
  setVoiceVolume as applyVoiceVolume,
  stopSpeaking,
  type NarratorId,
} from './audio/speech';
import { synth } from './audio/synth';
import { useSynth } from './audio/useSynth';
import { FreePlay } from './components/FreePlay';
import { hasSharedProgression } from './components/chordfinder/shareLink';
import { ErrorScreen } from './components/ErrorScreen';
import { Home } from './components/Home';
import { Jam } from './components/Jam';
import { ChordChef } from './components/ChordChef';
import { FrogLeap } from './components/frog/FrogLeap';
import { NoteInvaders } from './components/NoteInvaders';
import { SoundCheck } from './components/SoundCheck';
import { Icon } from './components/Icon';
import { ImportSong } from './components/ImportSong';
import { PlayAlong } from './components/PlayAlong';
import { LessonView } from './components/LessonView';
import { Profiles } from './components/Profiles';
import { Settings } from './components/Settings';
import { VolumeBar } from './components/VolumeBar';
import { Setup } from './components/Setup';
import { ALL_LESSONS, findLesson } from './content/course';
import { bus } from './input/bus';
import { useComputerKeys } from './input/useComputerKeys';
import { useMic } from './input/useMic';
import { useMidi } from './input/useMidi';
import { isSong } from './music/midiImport';
import type { Song } from './music/song';
import { ChordFinder, EchoParrot, GhostHouse, TrainDriver } from './lazyScreens';
import { EMPTY_PROGRESS, isProgress, newProfile, withStars, type ProgressData } from './progress';
import { setFunMode } from './audio/phrases';
import { applyTheme, getTheme } from './themes';
import { forgetPlayer, usePersistentState, usePlayerSetting } from './usePersistentState';

type Screen =
  | { name: 'home' }
  | { name: 'profiles' }
  | { name: 'settings' }
  | { name: 'free' }
  | { name: 'jam' }
  | { name: 'chords' }
  | { name: 'parrot' }
  | { name: 'invaders' }
  | { name: 'train' }
  | { name: 'frog' }
  | { name: 'chef' }
  | { name: 'ghosts' }
  | { name: 'soundcheck' }
  | { name: 'lesson'; id: string }
  | { name: 'import' }
  | { name: 'setup' }
  | { name: 'song'; id: string };

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isSongList = (v: unknown): v is Song[] => Array.isArray(v) && v.every(isSong);
const isUnit = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;

export function App() {
  const [progress, setProgress] = usePersistentState<ProgressData>('pianopath.progress', EMPTY_PROGRESS, isProgress);
  // Every setting below belongs to the player who is playing now.
  const playerId = progress.activeId;
  const [showNames, setShowNames] = usePlayerSetting(playerId, 'names', true, isBool);
  const [unlockAll, setUnlockAll] = usePlayerSetting(playerId, 'unlockAll', false, isBool);
  const [micOn, setMicOn] = usePlayerSetting(playerId, 'mic', false, isBool);
  const [micSensitivity, setMicSensitivity] = usePlayerSetting(playerId, 'micSensitivity', 0.6, isUnit);
  const [speech, setSpeech] = usePlayerSetting(playerId, 'speech', true, isBool);
  const [setupDone, setSetupDone] = usePersistentState('pianopath.setupDone', false, isBool);
  useEffect(() => setSpeechEnabled(speech), [speech]);
  const [voiceVolume, setVoiceVolume] = usePlayerSetting(playerId, 'voiceVolume', 0.6, isUnit);
  useEffect(() => applyVoiceVolume(voiceVolume), [voiceVolume]);
  const [narrator, setNarrator] = usePlayerSetting<NarratorId>(playerId, 'narrator', 'heart', isNarrator);
  const [fun, setFun] = usePlayerSetting(playerId, 'fun', true, isBool);
  setFunMode(fun); // before rendering, so every screen uses the right wording
  useEffect(() => applyNarrator(narrator), [narrator]);
  const [mySongs, setMySongs] = usePersistentState<Song[]>('pianopath.mySongs', [], isSongList);
  // A shared chords link opens Chord finder straight away.
  const [screen, setScreen] = useState<Screen>(() =>
    hasSharedProgression(location.hash) ? { name: 'chords' } : { name: 'home' },
  );
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set());
  const [keysBase, setKeysBase] = useState(60);
  const [touch] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false);

  const sound = useSynth(playerId);
  const midi = useMidi();
  const mic = useMic(micOn, micSensitivity);
  useComputerKeys(keysBase);

  // Track held notes and play them (except the microphone: that's a real piano already).
  useEffect(
    () =>
      bus.on((e) => {
        setHeld((prev) => {
          const next = new Set(prev);
          if (e.type === 'on') next.add(e.midi);
          else next.delete(e.midi);
          return next;
        });
        if (e.source === 'mic') return;
        // Always let go, even if the sound was switched off while the key was down.
        if (e.type === 'off') synth.noteOff(e.midi);
        else if (sound.soundOn) synth.noteOn(e.midi, e.velocity);
      }),
    [sound.soundOn],
  );

  const profile = progress.profiles.find((p) => p.id === progress.activeId) ?? null;
  const updateProfile = useCallback(
    (id: string, fn: (p: ProgressData['profiles'][number]) => ProgressData['profiles'][number]) =>
      setProgress((prev) => ({ ...prev, profiles: prev.profiles.map((p) => (p.id === id ? fn(p) : p)) })),
    [setProgress],
  );

  const theme = getTheme(profile?.theme);
  useEffect(() => applyTheme(theme), [theme]);
  const setTheme = useCallback(
    (id: string) => profile && updateProfile(profile.id, (p) => ({ ...p, theme: id })),
    [profile, updateProfile],
  );

  const ctx: AppContextValue = useMemo(
    () => ({
      settings: {
        showNames,
        setShowNames,
        unlockAll,
        setUnlockAll,
        micOn,
        setMicOn,
        micSensitivity,
        setMicSensitivity,
        speech,
        setSpeech,
        voiceVolume,
        setVoiceVolume,
        narrator,
        setNarrator,
        fun,
        setFun,
      },
      sound,
      midi,
      mic,
      held,
      keysBase,
      setKeysBase,
      theme,
      setTheme,
      touch,
      playerId,
    }),
    [
      showNames,
      setShowNames,
      unlockAll,
      setUnlockAll,
      micOn,
      setMicOn,
      micSensitivity,
      setMicSensitivity,
      speech,
      setSpeech,
      voiceVolume,
      setVoiceVolume,
      narrator,
      setNarrator,
      fun,
      setFun,
      sound,
      midi,
      mic,
      held,
      keysBase,
      theme,
      setTheme,
      touch,
      playerId,
    ],
  );

  // Nothing booked or being said on one screen carries on into the next.
  useEffect(
    () => () => {
      stopSpeaking();
      synth.stopScheduled();
    },
    [screen],
  );
  // A shared chords link opened while the app is already running.
  useEffect(() => {
    const check = () => {
      if (hasSharedProgression(location.hash)) setScreen((s) => (s.name === 'chords' ? s : { name: 'chords' }));
    };
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []);

  const goHome = () => setScreen({ name: 'home' });

  let content: React.ReactNode;
  if (!profile || screen.name === 'profiles') {
    content = (
      <Profiles
        profiles={progress.profiles}
        activeId={progress.activeId}
        onPick={(id) => {
          setProgress({ ...progress, activeId: id });
          goHome();
        }}
        onAdd={(name, avatar) => {
          const p = newProfile(name, avatar);
          setProgress({ profiles: [...progress.profiles, p], activeId: p.id });
          goHome();
        }}
        onRemove={(id) => {
          forgetPlayer(id);
          setProgress({
            profiles: progress.profiles.filter((p) => p.id !== id),
            activeId: progress.activeId === id ? null : progress.activeId,
          });
        }}
        onBack={profile ? goHome : undefined}
      />
    );
  } else if (!setupDone || screen.name === 'setup') {
    content = (
      <Setup
        onDone={() => {
          setSetupDone(true);
          goHome();
        }}
      />
    );
  } else if (screen.name === 'settings') {
    content = (
      <Settings
        onBack={goHome}
        onSetup={() => setScreen({ name: 'setup' })}
        onSoundCheck={() => setScreen({ name: 'soundcheck' })}
      />
    );
  } else if (screen.name === 'soundcheck') {
    content = <SoundCheck onBack={() => setScreen({ name: 'settings' })} />;
  } else if (screen.name === 'free') {
    content = (
      <FreePlay
        onBack={goHome}
        maker={profile.name}
        mySongs={mySongs}
        onSave={(song) => setMySongs([...mySongs, song])}
        onOpenSong={(id) => setScreen({ name: 'song', id })}
      />
    );
  } else if (screen.name === 'jam') {
    content = <Jam onBack={goHome} />;
  } else if (screen.name === 'invaders') {
    content = <NoteInvaders onBack={goHome} />;
  } else if (screen.name === 'train') {
    content = (
      <Suspense fallback={null}>
        <TrainDriver onBack={goHome} />
      </Suspense>
    );
  } else if (screen.name === 'frog') {
    content = <FrogLeap onBack={goHome} />;
  } else if (screen.name === 'chef') {
    content = <ChordChef onBack={goHome} avatar={profile.avatar} />;
  } else if (screen.name === 'ghosts') {
    content = (
      <Suspense fallback={null}>
        <GhostHouse avatar={profile.avatar} onBack={goHome} />
      </Suspense>
    );
  } else if (screen.name === 'chords') {
    content = (
      <Suspense fallback={null}>
        <ChordFinder onBack={goHome} />
      </Suspense>
    );
  } else if (screen.name === 'parrot') {
    content = (
      <Suspense fallback={null}>
        <EchoParrot onBack={goHome} />
      </Suspense>
    );
  } else if (screen.name === 'import') {
    content = (
      <ImportSong
        onBack={goHome}
        onSave={(song) => {
          setMySongs([...mySongs, song]);
          setScreen({ name: 'song', id: song.id });
        }}
      />
    );
  } else if (screen.name === 'song' && mySongs.some((s) => s.id === screen.id)) {
    const song = mySongs.find((s) => s.id === screen.id)!;
    content = (
      <div className="lesson">
        <header className="lesson-head">
          <button className="icon-btn" onClick={goHome}>
            <Icon name="back" size={20} />
            <span>Songs</span>
          </button>
          <h1>{song.title}</h1>
          <span className="spacer" />
          <button
            className="icon-btn"
            onClick={() => {
              if (!confirm(`Remove "${song.title}" from My songs?`)) return;
              setMySongs(mySongs.filter((s) => s.id !== song.id));
              goHome();
            }}
          >
            <Icon name="trash" size={18} />
            <span>Remove</span>
          </button>
        </header>
        <main className="lesson-body">
          <PlayAlong
            key={song.id}
            song={song}
            bestStars={profile.stars[`my:${song.id}`] ?? 0}
            onFinish={(score) => updateProfile(profile.id, (p) => withStars(p, `my:${song.id}`, score.stars))}
            next={{ label: 'Done', go: goHome }}
          />
        </main>
      </div>
    );
  } else if (screen.name === 'lesson') {
    const found = findLesson(screen.id);
    if (!found) content = null;
    else {
      const nextLesson = ALL_LESSONS[found.index + 1];
      content = (
        <LessonView
          key={found.lesson.id}
          lesson={found.lesson}
          nextLesson={nextLesson}
          bestStars={profile.stars[found.lesson.id] ?? 0}
          mustPass={!unlockAll}
          onComplete={(stars) => updateProfile(profile.id, (p) => withStars(p, found.lesson.id, stars))}
          onExit={goHome}
          onNextLesson={() => nextLesson && setScreen({ name: 'lesson', id: nextLesson.id })}
        />
      );
    }
  } else {
    content = (
      <Home
        profile={profile}
        mySongs={mySongs}
        onSong={(id) => setScreen({ name: 'song', id })}
        onAddSong={() => setScreen({ name: 'import' })}
        onLesson={(id) => setScreen({ name: 'lesson', id })}
        onProfiles={() => setScreen({ name: 'profiles' })}
        onSettings={() => setScreen({ name: 'settings' })}
        onFreePlay={() => setScreen({ name: 'free' })}
        onJam={() => setScreen({ name: 'jam' })}
        onChords={() => setScreen({ name: 'chords' })}
        onParrot={() => setScreen({ name: 'parrot' })}
        onInvaders={() => setScreen({ name: 'invaders' })}
        onTrain={() => setScreen({ name: 'train' })}
        onFrog={() => setScreen({ name: 'frog' })}
        onChef={() => setScreen({ name: 'chef' })}
        onGhosts={() => setScreen({ name: 'ghosts' })}
      />
    );
  }

  return (
    <AppContext.Provider value={ctx}>
      <div className="app">
        <VolumeBar />
        <div className="screen">
          <ErrorScreen key={screen.name} onHome={goHome}>
            {content}
          </ErrorScreen>
        </div>
        {sound.soundOn && sound.suspended && (
          <div className="tap-sound" aria-hidden>
            <Icon name="sound" size={16} /> Tap anywhere to turn on sound
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
