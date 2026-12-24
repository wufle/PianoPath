import { useState } from 'react';
import { useApp } from '../AppContext';
import { ALL_LESSONS, COURSE } from '../content/course';
import { difficulty } from '../music/midiImport';
import type { Song } from '../music/song';
import {
  PASS_STARS,
  currentUnitIndex,
  hasPassed,
  isUnlocked,
  nextLessonId,
  streak,
  totalStars,
  unitProgress,
  type Profile,
} from '../progress';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { JokeButton } from './JokeButton';
import { LessonArt, SongArt } from './LessonArt';
import { Parrot } from './Parrot';
import { ChefArt } from './chef/ChefArt';
import { InvaderArt } from './InvaderArt';
import { FrogArt } from './frog/FrogArt';
import { GhostArt } from './ghosthouse/GhostArt';
import { ChordsArt, FreePlayArt, JamArt } from './PlayArt';
import { TrainArt } from './TrainArt';

interface Props {
  profile: Profile;
  mySongs: Song[];
  onLesson: (id: string) => void;
  onSong: (id: string) => void;
  onAddSong: () => void;
  onProfiles: () => void;
  onSettings: () => void;
  onFreePlay: () => void;
  onJam: () => void;
  onChords: () => void;
  onParrot: () => void;
  onInvaders: () => void;
  onTrain: () => void;
  onFrog: () => void;
  onChef: () => void;
  onGhosts: () => void;
}

export function Stars({ n, of = 3, size = 16 }: { n: number; of?: number; size?: number }) {
  return (
    <span className="stars-row" aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => i + 1).map((i) => (
        <Icon key={i} name="star" size={size} className={i <= n ? 'on' : ''} />
      ))}
    </span>
  );
}

export function Home({
  profile,
  mySongs,
  onLesson,
  onSong,
  onAddSong,
  onProfiles,
  onSettings,
  onFreePlay,
  onJam,
  onChords,
  onParrot,
  onInvaders,
  onTrain,
  onFrog,
  onChef,
  onGhosts,
}: Props) {
  const { settings, midi, mic, theme } = useApp();
  const UNIT_COLOURS = theme.units;
  const nextId = nextLessonId(profile);
  const nextIndex = ALL_LESSONS.findIndex((l) => l.id === nextId);
  const next = ALL_LESSONS[nextIndex];
  const nextUnit = COURSE.findIndex((u) => u.lessons.some((l) => l.id === nextId));
  const days = streak(profile);
  const played = ALL_LESSONS.some((l) => profile.stars[l.id]);
  const done = ALL_LESSONS.filter((l) => hasPassed(profile, l.id)).length;
  const nextStars = next ? (profile.stars[next.id] ?? 0) : 0;
  const starsToGo = PASS_STARS - nextStars;
  // Only the unit you're working on starts open; tap a folded unit to open it.
  const [openUnits, setOpenUnits] = useState<Set<number>>(() => new Set([currentUnitIndex(profile)]));
  const toggleUnit = (u: number) =>
    setOpenUnits((s) => {
      const n = new Set(s);
      if (n.has(u)) n.delete(u);
      else n.add(u);
      return n;
    });

  const input =
    midi.devices.length > 0
      ? { icon: 'keyboard' as const, text: midi.devices.join(', '), ok: true }
      : mic.status === 'on'
        ? { icon: 'mic' as const, text: 'Listening to your piano', ok: true }
        : { icon: 'keyboard' as const, text: 'Connect a keyboard', ok: false };

  return (
    <div className="home">
      <header className="top">
        <div className="logo">
          <Logo />
          PianoPath
        </div>
        <span className="spacer" />
        <button className="icon-btn" onClick={onSettings} title="Settings">
          <Icon name="gear" />
          <span>Settings</span>
        </button>
        <button className="who" onClick={onProfiles} title="Change player">
          <Avatar id={profile.avatar} size={34} />
          <span>{profile.name}</span>
        </button>
      </header>

      <section className="hero">
        <div className="hello">
          <p className="eyebrow">{!played ? 'Welcome' : `${done} of ${ALL_LESSONS.length} lessons done`}</p>
          <h1>Hi, {profile.name}</h1>
          <div className="stats">
            <span className="stat">
              <Icon name="star" size={18} className="on" /> {totalStars(profile)}
            </span>
            {days > 0 && (
              <span className="stat flame">
                <Icon name="flame" size={18} /> {days} day{days === 1 ? '' : 's'}
              </span>
            )}
            <button className={`stat input${input.ok ? ' ok' : ''}`} onClick={onSettings}>
              <Icon name={input.icon} size={18} /> {input.text}
            </button>
          </div>
          {settings.fun && <JokeButton avatar={profile.avatar} />}
        </div>
        {next && (
          <button
            className="continue"
            onClick={() => onLesson(next.id)}
            style={{ '--unit': UNIT_COLOURS[nextUnit % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <div className="continue-art">
              <LessonArt lesson={next} colour="#F2545B" />
            </div>
            <div className="continue-text">
              <small>
                {!played ? 'Start here' : 'Up next'} · Unit {nextUnit + 1}
              </small>
              <strong>{next.title}</strong>
              <span className="continue-goal">
                <Stars n={nextStars} size={15} />
                {starsToGo === 1 ? '1 more star opens the next lesson' : `${starsToGo} stars open the next lesson`}
              </span>
            </div>
            <span className="go">
              <Icon name="play" size={22} />
            </span>
          </button>
        )}
        {!next && <p className="all-done">You've finished every lesson. Play any song again to collect more stars.</p>}
      </section>

      <section className="unit mine play" aria-label="Play">
        <div className="unit-head">
          <h2>Play</h2>
          <p>Games, a band to jam with, and more.</p>
        </div>
        <div className="tiles">
          <button
            className="tile"
            onClick={onFreePlay}
            style={{ '--unit': UNIT_COLOURS[2 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <FreePlayArt />
            <span className="title">Free play</span>
            <span className="meta">
              <span className="tag">Play anything you like</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onJam}
            style={{ '--unit': UNIT_COLOURS[3 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <JamArt />
            <span className="title">Jam</span>
            <span className="meta">
              <span className="tag">Play with a band</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onChords}
            style={{ '--unit': UNIT_COLOURS[5 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <ChordsArt />
            <span className="title">Chords</span>
            <span className="meta">
              <span className="tag">Find any chord’s name</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onInvaders}
            style={{ '--unit': UNIT_COLOURS[1 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <span className="art invader-art">
              <InvaderArt level={{ clef: 'treble', notes: [60, 62, 64, 65, 67, 69, 71, 72] }} />
            </span>
            <span className="title">Note Invaders</span>
            <span className="meta">
              <span className="tag">Zap notes on the staff</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onParrot}
            style={{ '--unit': UNIT_COLOURS[4 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <span className="art game-art">
              <Parrot size={58} />
            </span>
            <span className="title">Echo Parrot</span>
            <span className="meta">
              <span className="tag">Copy the tune by ear</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onGhosts}
            style={{ '--unit': UNIT_COLOURS[5 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <GhostArt />
            <span className="title">Ghost House</span>
            <span className="meta">
              <span className="tag">Play softly and loudly</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onFrog}
            style={{ '--unit': UNIT_COLOURS[3 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <FrogArt />
            <span className="title">Frog Leap</span>
            <span className="meta">
              <span className="tag">Hop by steps and skips</span>
            </span>
          </button>
          <button
            className="tile"
            onClick={onTrain}
            style={{ '--unit': UNIT_COLOURS[2 % UNIT_COLOURS.length] } as React.CSSProperties}
          >
            <TrainArt />
            <span className="title">Train Driver</span>
            <span className="meta">
              <span className="tag">Keep a steady beat</span>
            </span>
          </button>
          <button className="tile" onClick={onChef} style={{ '--unit': UNIT_COLOURS[0] } as React.CSSProperties}>
            <ChefArt />
            <span className="title">Chord Chef</span>
            <span className="meta">
              <span className="tag">Cook up chords</span>
            </span>
          </button>
        </div>
      </section>

      <h2 className="course-title">Lessons</h2>
      {COURSE.map((unit, u) => {
        const colour = UNIT_COLOURS[u % UNIT_COLOURS.length]!;
        const open = openUnits.has(u);
        const prog = unitProgress(profile, u, settings.unlockAll);
        return (
          <section
            className={`unit${open ? '' : ' folded'}`}
            key={unit.id}
            style={{ '--unit': colour } as React.CSSProperties}
          >
            <button className="unit-head unit-toggle" onClick={() => toggleUnit(u)} aria-expanded={open}>
              <span className="unit-num">{prog.finished ? <Icon name="check" size={22} /> : u + 1}</span>
              <span className="unit-words">
                <h2>{unit.title}</h2>
                <p>{unit.blurb}</p>
              </span>
              <span className="unit-sum">
                {prog.started ? (
                  <>
                    <span className="unit-count">
                      {prog.done} of {prog.total}
                    </span>
                    <span className="stat">
                      <Icon name="star" size={15} className="on" /> {prog.stars}
                    </span>
                  </>
                ) : (
                  <Icon name="lock" size={18} />
                )}
                <Icon name="chevron" size={22} className="unit-chev" />
              </span>
            </button>
            {open && (
              <div className="tiles">
                {unit.lessons.map((lesson) => {
                  const index = ALL_LESSONS.indexOf(lesson);
                  const unlocked = isUnlocked(profile, index, settings.unlockAll);
                  const stars = profile.stars[lesson.id] ?? 0;
                  return (
                    <button
                      key={lesson.id}
                      className={`tile${unlocked ? '' : ' locked'}${lesson.id === nextId ? ' next' : ''}`}
                      disabled={!unlocked}
                      onClick={() => onLesson(lesson.id)}
                    >
                      <LessonArt lesson={lesson} colour={colour} />
                      <span className="title">{lesson.title}</span>
                      <span className="meta">
                        {unlocked ? <Stars n={stars} size={14} /> : <Icon name="lock" size={16} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}

      <section className="unit mine" style={{ '--unit': 'var(--rose)' } as React.CSSProperties}>
        <div className="unit-head">
          <h2>My songs</h2>
          <p>Make up your own in Free play (press Record), or add a song from a MIDI file.</p>
        </div>
        <div className="tiles">
          {mySongs.map((song) => (
            <button key={song.id} className="tile" onClick={() => onSong(song.id)}>
              <SongArt song={song} colour="#FF7AA2" />
              <span className="title">{song.title}</span>
              <span className="meta">
                <span className="tag">{song.madeBy ? `By ${song.madeBy}` : difficulty(song)}</span>
                <Stars n={profile.stars[`my:${song.id}`] ?? 0} size={14} />
              </span>
            </button>
          ))}
          <button className="tile add" onClick={onAddSong}>
            <span className="add-icon">
              <Icon name="plus" size={26} />
            </span>
            <span className="title">Add a song</span>
          </button>
        </div>
      </section>

      <footer className="foot">
        Get {PASS_STARS} stars on a lesson to open the next one. Grown-ups can open everything in Settings.
      </footer>
    </div>
  );
}

/** Three keys, the middle one pressed. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="logo-mark">
      <rect x="1" y="3" width="30" height="26" rx="8" style={{ fill: 'var(--kb-frame)' }} />
      <rect x="5" y="7" width="6.5" height="18" rx="2.5" fill="#fff" />
      <rect x="12.75" y="10" width="6.5" height="15" rx="2.5" fill="#FFC23D" />
      <rect x="20.5" y="7" width="6.5" height="18" rx="2.5" fill="#fff" />
    </svg>
  );
}
