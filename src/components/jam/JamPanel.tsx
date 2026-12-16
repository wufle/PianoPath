import { INSTRUMENTS, PART_NAMES, getInstrument } from '../../audio/jam/instruments';
import { soundOf, type JamSettings, type PartSetting } from '../../audio/jam/jamBand';
import { formatSeconds, recordings } from '../../audio/recorder';
import { VENUES, getVenue, type VenueId } from '../../music/ambience';
import { PARTS, PLAY_STYLES, STYLES, getStyle, type Part } from '../../music/band/styles';
import { Icon } from '../Icon';
import { PART_ICON } from './parts';

export type Tab = 'style' | 'band' | 'place' | 'recordings';

type Recording = ReturnType<typeof recordings.get>[number];

interface Props {
  jam: JamSettings;
  update: (fn: (s: JamSettings) => JamSettings) => void;
  tab: Tab;
  setTab: (t: Tab) => void;
  member: Part | null;
  setMember: (p: Part | null) => void;
  recs: readonly Recording[];
  /** What to say under the places (loading, press a key…). */
  placeNote: string;
  /** The skin's colours, one per style card. */
  colours: readonly string[];
}

function Switch({
  on,
  onChange,
  label,
  hint,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <button className="jx-switch" onClick={() => onChange(!on)} aria-pressed={on}>
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <span className={`switch ${on ? 'on' : ''}`} aria-hidden />
    </button>
  );
}

/** The settings beside the stage: the style, each band member, and where you're playing. */
export function JamPanel({ jam, update, tab, setTab, member, setMember, recs, placeNote, colours }: Props) {
  const style = getStyle(jam.style);
  const setPart = (p: Part, change: Partial<PartSetting>) =>
    update((s) => ({ ...s, parts: { ...s.parts, [p]: { ...s.parts[p], ...change } } }));
  const tabs: [Tab, string][] = [
    ['style', 'Style'],
    ['band', 'Band'],
    ['place', 'Place'],
  ];
  if (recs.length) tabs.push(['recordings', `Recordings (${recs.length})`]);

  return (
    <section className="jx-panel">
      <div className="seg jx-tabs" role="tablist">
        {tabs.map(([id, name]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'on' : ''}
            onClick={() => setTab(id)}
          >
            {name}
          </button>
        ))}
      </div>

      {tab === 'style' && (
        <div className="jx-scroll">
          <div className="genres">
            {STYLES.map((s, i) => (
              <button
                key={s.id}
                className={`genre ${s.id === jam.style ? 'on' : ''}`}
                style={{ '--unit': colours[i % colours.length] } as React.CSSProperties}
                onClick={() => update((x) => ({ ...x, style: s.id }))}
                aria-pressed={s.id === jam.style}
              >
                <strong>{s.name}</strong>
                <small>{s.blurb}</small>
              </button>
            ))}
          </div>

          <div className="jx-group">
            <h2>Chords</h2>
            <div className="seg">
              <button
                className={jam.mode === 'follow' ? 'on' : ''}
                onClick={() => update((s) => ({ ...s, mode: 'follow' }))}
              >
                Follow me
              </button>
              <button
                className={jam.mode === 'band' ? 'on' : ''}
                onClick={() => update((s) => ({ ...s, mode: 'band' }))}
              >
                The band picks
              </button>
            </div>
            <p className="jam-note">
              {jam.mode === 'follow'
                ? 'The band listens and finds chords that fit what you play. Chords with your left hand lead the band straight away.'
                : 'The band plays its own chords in your key. Watch the chord strip to see what comes next.'}
            </p>
          </div>

          <div className="jx-group">
            <h2>Count-in</h2>
            <div className="seg">
              <button
                className={jam.countIn === 'off' ? 'on' : ''}
                onClick={() => update((s) => ({ ...s, countIn: 'off' }))}
              >
                Off
              </button>
              <button
                className={jam.countIn === 'sticks' ? 'on' : ''}
                onClick={() => update((s) => ({ ...s, countIn: 'sticks' }))}
              >
                Drum sticks
              </button>
            </div>
            <p className="jam-note">
              {jam.countIn === 'off'
                ? 'The band starts on your first note.'
                : 'The drummer clicks four beats before the band starts, so you can come in together.'}
            </p>
          </div>
        </div>
      )}

      {tab === 'band' && (
        <div className="jx-scroll">
          <div className="jx-row me">
            <Icon name="keyboard" size={22} />
            <span className="jx-row-name">
              <strong>You</strong>
              <small>Your piano</small>
            </span>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={jam.me}
              onChange={(e) => update((s) => ({ ...s, me: Number(e.target.value) }))}
              aria-label="Your piano volume"
            />
          </div>

          {PARTS.map((p) => {
            const ps = jam.parts[p];
            const open = member === p;
            const play = PLAY_STYLES[p].find((o) => o.id === ps.play) ?? PLAY_STYLES[p][0]!;
            return (
              <div key={p} className={`jx-part ${ps.on ? 'on' : 'off'} ${open ? 'open' : ''}`}>
                <div className="jx-row">
                  <button className="jx-row-main" onClick={() => setMember(open ? null : p)} aria-expanded={open}>
                    <Icon name={PART_ICON[p]} size={22} />
                    <span className="jx-row-name">
                      <strong>{PART_NAMES[p]}</strong>
                      <small>
                        {ps.on ? getInstrument(soundOf(jam, p)).name : 'Off'}
                        {ps.on && play.id !== 'band' ? ` · ${play.name}` : ''}
                      </small>
                    </span>
                    <Icon name={open ? 'up' : 'down'} size={16} />
                  </button>
                  <button
                    className={`switch ${ps.on ? 'on' : ''}`}
                    onClick={() => setPart(p, { on: !ps.on })}
                    aria-pressed={ps.on}
                    aria-label={ps.on ? `Turn ${PART_NAMES[p]} off` : `Turn ${PART_NAMES[p]} on`}
                  />
                </div>
                {open && (
                  <div className="jx-part-detail">
                    <label className="jx-volume">
                      <span>Volume</span>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={ps.volume}
                        onChange={(e) => setPart(p, { volume: Number(e.target.value), on: true })}
                        aria-label={`${PART_NAMES[p]} volume`}
                      />
                    </label>
                    <div className="jx-sub-head">How they play</div>
                    <div className="seg small wrap">
                      {PLAY_STYLES[p].map((o) => (
                        <button
                          key={o.id}
                          className={ps.play === o.id ? 'on' : ''}
                          onClick={() => setPart(p, { play: o.id, on: true })}
                        >
                          {o.name}
                        </button>
                      ))}
                    </div>
                    <p className="jam-note">{play.hint}.</p>
                    <div className="jx-sub-head">Sound</div>
                    <div className="jx-chips">
                      <button
                        className={`chip${ps.sound === 'style' ? ' on' : ''}`}
                        onClick={() => setPart(p, { sound: 'style', on: true })}
                      >
                        {style.name}'s choice: {getInstrument(style.sounds[p]).name}
                      </button>
                      {INSTRUMENTS.filter((i) => i.part === p && i.id !== style.sounds[p]).map((i) => (
                        <button
                          key={i.id}
                          className={`chip${ps.sound === i.id ? ' on' : ''}`}
                          onClick={() => setPart(p, { sound: i.id, on: true })}
                          title={i.blurb}
                        >
                          {i.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <div className="jx-group">
            <Switch
              on={jam.follow}
              onChange={(on) => update((s) => ({ ...s, follow: on }))}
              label="Band follows how I play"
              hint={
                jam.follow
                  ? 'More notes: the band gets bigger. Play gently and it calms down.'
                  : 'The band keeps the same groove all the time.'
              }
            />
            <Switch
              on={jam.duck}
              onChange={(on) => update((s) => ({ ...s, duck: on }))}
              label="Band makes room for me"
              hint={
                jam.duck
                  ? 'The chord players get a little softer while you play.'
                  : 'The band stays at the same loudness.'
              }
            />
          </div>
        </div>
      )}

      {tab === 'place' && (
        <div className="jx-scroll">
          <div className="genres venues">
            {[null, ...VENUES.map((v) => v.id)].map((id, i) => {
              const v = id ? getVenue(id) : null;
              return (
                <button
                  key={id ?? 'none'}
                  className={`genre ${id === jam.venue ? 'on' : ''}`}
                  style={{ '--unit': id ? colours[(i + 3) % colours.length] : 'var(--muted)' } as React.CSSProperties}
                  onClick={() => update((s) => ({ ...s, venue: id }))}
                  aria-pressed={id === jam.venue}
                >
                  <strong>{v ? v.name : 'Just us'}</strong>
                  <small>{v ? v.blurb : 'No background sounds.'}</small>
                </button>
              );
            })}
          </div>
          {jam.venue && (
            <label className="jx-volume">
              <span>Background</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={jam.venueVolume}
                onChange={(e) => update((s) => ({ ...s, venueVolume: Number(e.target.value) }))}
                aria-label="Background volume"
              />
            </label>
          )}
          <p className="jam-note">{placeNote}</p>
        </div>
      )}

      {tab === 'recordings' && (
        <div className="jx-scroll">
          <ul className="recordings">
            {recs.map((r) => (
              <li key={r.id}>
                <div className="rec-head">
                  <strong>{r.title}</strong>
                  <small>{formatSeconds(r.seconds)}</small>
                </div>
                <audio controls preload="metadata" src={r.url} />
                <div className="rec-actions">
                  <a className="btn small ghost" href={r.url} download={r.file}>
                    <Icon name="save" size={16} /> Save
                  </a>
                  <button className="btn small ghost" onClick={() => recordings.remove(r.id)}>
                    <Icon name="trash" size={16} /> Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="jam-note">These stay until you close PianoPath. Press Save to keep one for ever.</p>
        </div>
      )}
    </section>
  );
}

export type { VenueId };
