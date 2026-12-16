import { useRef, useState } from 'react';
import { getInstrument, PART_NAMES } from '../../audio/jam/instruments';
import { soundOf, tempoOf, type BandSnapshot, type JamSettings } from '../../audio/jam/jamBand';
import { PARTS, PLAY_STYLES, getStyle, type Part } from '../../music/band/styles';
import { MAX_TEMPO, MIN_TEMPO, tapTempo } from '../../music/band/tempo';
import { Icon } from '../Icon';
import { PART_ICON } from './parts';

const STATUS: Record<NonNullable<BandSnapshot['reason']>, string> = {
  start: 'Listening for your key…',
  keep: 'Following you',
  tune: 'Following you',
  chords: 'Following your left hand',
  fix: 'Following you',
  pattern: 'Play along with the band',
};

const ENERGY = ['Gentle', 'Grooving', 'Big'];

/** Speed in beats per minute: buttons, and tapping along. */
function Tempo({ tempo, onTempo }: { tempo: number; onTempo: (bpm: number) => void }) {
  const taps = useRef<number[]>([]);
  const [tapped, setTapped] = useState(false);
  const tap = () => {
    taps.current = [...taps.current.slice(-7), performance.now() / 1000];
    const bpm = tapTempo(taps.current);
    if (bpm !== null) onTempo(bpm);
    setTapped(true);
    window.setTimeout(() => setTapped(false), 120);
  };
  return (
    <div className="jx-tempo" role="group" aria-label="Speed">
      <button onClick={() => onTempo(tempo - 5)} disabled={tempo <= MIN_TEMPO} aria-label="Slower">
        −
      </button>
      <span className="bpm">
        <strong>{tempo}</strong> BPM
      </span>
      <button onClick={() => onTempo(tempo + 5)} disabled={tempo >= MAX_TEMPO} aria-label="Faster">
        +
      </button>
      <button className={`tap ${tapped ? 'on' : ''}`} onClick={tap} title="Tap in time to set the speed">
        Tap
      </button>
    </div>
  );
}

interface Props {
  snap: BandSnapshot;
  jam: JamSettings;
  armed: boolean;
  selected: Part | null;
  onTempo: (bpm: number) => void;
  onSelect: (part: Part) => void;
  onToggle: (part: Part) => void;
}

/** The stage: style, key and speed; the chord; and the band members, who light up when they play. */
export function JamStage({ snap, jam, armed, selected, onTempo, onSelect, onToggle }: Props) {
  const style = getStyle(jam.style);
  const live = snap.playing && snap.countIn === 0;
  const past = (snap.history.at(-1) === snap.chord ? snap.history.slice(0, -1) : snap.history).slice(-3);

  let centre: React.ReactNode;
  if (!snap.playing)
    centre = (
      <div className="jx-idle">
        <p className="jx-title">{armed ? 'Play anything. The band will follow you.' : 'The band is taking a break.'}</p>
        <p className="jx-sub">
          {armed
            ? jam.countIn === 'off'
              ? 'Or press Start to begin with the band.'
              : 'Or press Start to hear the count-in.'
            : 'Press Start to play again.'}
        </p>
      </div>
    );
  else if (snap.countIn > 0)
    centre = (
      <p className="jx-count" key={snap.countIn}>
        {snap.countIn}
      </p>
    );
  else
    centre = (
      <div className="jx-live">
        <div className={`jx-chord ${snap.tentative ? 'listening' : ''}`}>{snap.chord || '·'}</div>
        <p className="jx-status">
          {snap.ending ? "That's the end. Nice playing!" : snap.reason ? STATUS[snap.reason] : ''}
        </p>
        <div className="jx-strip" aria-label="Chords">
          {past.map((c, i) => (
            <span key={`p${i}`} className="past">
              {c}
            </span>
          ))}
          {snap.chord && <span className="now">{snap.chord}</span>}
          {snap.upcoming.map((c, i) => (
            <span key={`n${i}`} className="next">
              {c}
            </span>
          ))}
        </div>
      </div>
    );

  return (
    <section className="jx-stage">
      <div className="jx-top">
        <span className="jx-pill">
          <strong>{style.name}</strong>
          {live && snap.key && <span> · {snap.key}</span>}
        </span>
        <Tempo tempo={tempoOf(jam)} onTempo={onTempo} />
      </div>

      <div className="jx-centre">{centre}</div>

      <div className="jx-meter">
        <div className="jx-beats" aria-hidden>
          {[0, 1, 2, 3].map((b) => (
            <span key={b} className={live && b === snap.beat ? 'on' : ''} />
          ))}
        </div>
        {live && jam.follow && !snap.ending && (
          <span className={`jx-energy level-${snap.energy}`}>
            <span className="bars" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            {ENERGY[snap.energy]}
          </span>
        )}
      </div>

      <div className="jx-members">
        {PARTS.map((p) => {
          const ps = jam.parts[p];
          const play = PLAY_STYLES[p].find((o) => o.id === ps.play);
          return (
            <div
              key={p}
              className={`jx-member ${ps.on ? 'on' : 'off'} ${live && snap.hits.includes(p) ? 'hit' : ''} ${selected === p ? 'selected' : ''}`}
            >
              <button
                className="jx-member-body"
                onClick={() => onSelect(p)}
                aria-label={`${PART_NAMES[p]} settings`}
                title={
                  ps.on
                    ? `${getInstrument(soundOf(jam, p)).name}${play && play.id !== 'band' ? `, ${play.name}` : ''}`
                    : 'Off'
                }
              >
                <Icon name={PART_ICON[p]} size={20} />
                <span className="name">{PART_NAMES[p]}</span>
              </button>
              <button
                className="jx-power"
                onClick={() => onToggle(p)}
                aria-pressed={ps.on}
                aria-label={ps.on ? `Turn ${PART_NAMES[p]} off` : `Turn ${PART_NAMES[p]} on`}
                title={ps.on ? 'Turn off' : 'Turn on'}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
