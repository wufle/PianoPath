/** Echo Parrot: pick a rival, then out-sing it: copy its tunes, make up ones it can't copy. */
import { useEffect, useState } from 'react';
import { useApp } from '../../AppContext';
import { previewLead } from '../../audio/birdBattle';
import { stopSpeaking } from '../../audio/speech';
import { synth } from '../../audio/synth';
import {
  BIRDS,
  EMPTY_BATTLE_STASH,
  LADDER,
  LEAD_SOUNDS,
  OUTFITS,
  RIVALS,
  hasBird,
  isBattleRecords,
  isBattleStash,
  isOpen,
  oldLongest,
  rivalOf,
  withBattleBest,
  type BattleRecords,
  type BattleStash,
  type RivalId,
} from '../../music/parrot';
import { usePlayerState } from '../../usePlayerState';
import { Icon } from '../Icon';
import { Battle } from './Battle';
import { BirdPortrait, Feather, RivalArt } from './BirdArt';
import './parrot.css';

const anything = (v: unknown): v is unknown => v !== undefined;

export function EchoParrot({ onBack }: { onBack: () => void }) {
  const { theme, settings } = useApp();
  const [records, setRecords] = usePlayerState<BattleRecords>('parrotBattle', {}, isBattleRecords);
  const [stash, setStash] = usePlayerState<BattleStash>('parrotStash', EMPTY_BATTLE_STASH, isBattleStash);
  // Records from before this was a battle: the longest tune still stands, in the mirror.
  const [old] = usePlayerState<unknown>('parrotBest', null, anything);
  const [open, setOpen] = useState<RivalId | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => stopSpeaking(), []);

  const challenge = (id: RivalId) => {
    synth.unlock();
    setOpen(id);
    setRound((r) => r + 1);
  };

  if (open) {
    const rival = rivalOf(open);
    const next = LADDER[LADDER.findIndex((r) => r.id === open) + 1];
    return (
      <Battle
        key={round}
        rival={rival}
        stash={stash}
        best={records[open]}
        longestBefore={rival.endless ? Math.max(records.mirror?.longest ?? 0, oldLongest(old)) : 0}
        newBird={!rival.endless && !records[open]?.won}
        onDress={(change) => setStash((s) => ({ ...s, ...change }))}
        onFinish={(run) => {
          setRecords((r) => withBattleBest(r, open, run));
          setStash((s) => ({ ...s, feathers: s.feathers + run.loot }));
        }}
        onAgain={() => challenge(open)}
        onNext={!rival.endless && next ? () => challenge(next.id) : undefined}
        onLevels={() => setOpen(null)}
      />
    );
  }

  return (
    <div className="eb">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Home</span>
        </button>
        <h1>Echo Parrot</h1>
      </header>
      <main className="eb-menu">
        <p className="eb-how">
          Sound battle. They sing, you copy it by ear. Then you make one up, and they have to copy you. Whoever runs out
          of feathers goes home bald.
        </p>
        <Locker records={records} stash={stash} onChange={(c) => setStash((s) => ({ ...s, ...c }))} />
        <div className="tiles">
          {RIVALS.map((r, i) => {
            const best = records[r.id];
            const unlocked = isOpen(r.id, records, settings.unlockAll);
            const before = LADDER[i - 1];
            const longest = r.endless ? Math.max(best?.longest ?? 0, oldLongest(old)) : 0;
            return (
              <button
                key={r.id}
                className={`tile eb-tile${unlocked ? '' : ' shut'}`}
                style={{ '--unit': theme.units[i % theme.units.length] } as React.CSSProperties}
                disabled={!unlocked}
                onClick={() => challenge(r.id)}
              >
                <RivalArt rival={r.id} you={stash.bird} beaten={best?.won} />
                {best?.won && <span className="eb-stamp">{best.flawless ? 'Flawless' : 'Plucked'}</span>}
                <span className="title">{r.endless ? r.name : `${i + 1}. ${r.name}`}</span>
                <span className="blurb">{r.blurb}</span>
                <span className="meta">
                  <span className="tag">
                    {!unlocked && before ? (
                      <>
                        <Icon name="lock" size={12} /> Beat {before.name} first
                      </>
                    ) : r.endless ? (
                      longest ? (
                        `Longest: ${longest} notes`
                      ) : (
                        'Not played'
                      )
                    ) : best ? (
                      `Best: ${best.score}`
                    ) : (
                      'Not played'
                    )}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </div>
  );
}

const TABS = ['Birds', 'Outfits', 'Sounds'] as const;

/** Your bird, what it wears and what it sounds like. */
function Locker({
  records,
  stash,
  onChange,
}: {
  records: BattleRecords;
  stash: BattleStash;
  onChange: (change: Partial<BattleStash>) => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Birds');
  const wears = [stash.neck, stash.face, stash.hat];
  const price = (feathers: number) => (
    <small>
      <Icon name="lock" size={11} /> {feathers} <Feather size={13} />
    </small>
  );
  const next = [...OUTFITS, ...LEAD_SOUNDS]
    .filter((x) => x.feathers > stash.feathers)
    .sort((a, b) => a.feathers - b.feathers)[0];
  return (
    <section className="eb-locker" aria-label="Your bird">
      <div className="eb-you">
        <BirdPortrait bird={stash.bird} wears={wears} moving />
      </div>
      <div className="eb-shelf">
        <div className="eb-tabs">
          {TABS.map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
          <span className="eb-pile">
            <Feather size={20} /> {stash.feathers}
          </span>
        </div>
        <div className="eb-items">
          {tab === 'Birds' &&
            BIRDS.map((b) => {
              const mine = hasBird(b.id, records);
              return (
                <button
                  key={b.id}
                  className={`eb-item bird${stash.bird === b.id ? ' on' : ''}`}
                  disabled={!mine}
                  aria-pressed={stash.bird === b.id}
                  onClick={() => onChange({ bird: b.id })}
                >
                  <BirdPortrait bird={b.id} locked={!mine} />
                  <strong>{b.name}</strong>
                  {!mine && (
                    <small>
                      <Icon name="lock" size={11} /> Beat them
                    </small>
                  )}
                </button>
              );
            })}
          {tab === 'Outfits' &&
            OUTFITS.map((o) => {
              const mine = stash.feathers >= o.feathers;
              const on = stash[o.slot] === o.id;
              return (
                <button
                  key={o.id}
                  className={`eb-item${on ? ' on' : ''}`}
                  disabled={!mine}
                  aria-pressed={on}
                  onClick={() => onChange({ [o.slot]: on ? null : o.id })}
                >
                  <strong>{o.name}</strong>
                  {!mine ? price(o.feathers) : <small>{on ? 'Take off' : 'Put on'}</small>}
                </button>
              );
            })}
          {tab === 'Sounds' &&
            LEAD_SOUNDS.map((s) => {
              const mine = stash.feathers >= s.feathers;
              const on = stash.sound === s.id;
              return (
                <button
                  key={s.id}
                  className={`eb-item${on ? ' on' : ''}`}
                  disabled={!mine}
                  aria-pressed={on}
                  onClick={() => {
                    synth.unlock();
                    onChange({ sound: s.id });
                    previewLead(s.id);
                  }}
                >
                  <strong>{s.name}</strong>
                  {!mine ? price(s.feathers) : <small>{on ? 'In use' : 'Use it'}</small>}
                </button>
              );
            })}
        </div>
        <p className="eb-next">
          {next
            ? `${next.name} in ${next.feathers - stash.feathers} more feather${next.feathers - stash.feathers === 1 ? '' : 's'}. You get them by pulling them out of rivals.`
            : 'You own everything. The birds of this town are cold and it’s your fault.'}
        </p>
      </div>
    </section>
  );
}
