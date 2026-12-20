import { useEffect, useState } from 'react';
import { formatChord } from '../../music/chordfinder/chordName';
import { keyLabel, type MusicalKey } from '../../music/chordfinder/key';
import { writeMidiFile } from '../../music/chordfinder/midiFile';
import {
  moveItem,
  progressionText,
  removeItem,
  type ProgressionItem,
  type SavedProgression,
} from '../../music/chordfinder/progression';
import type { Suggestion } from '../../music/chordfinder/suggest';
import { replaceItem, inContext } from '../../music/chordfinder/variations';
import { ChordChips } from './ChordChips';
import { ChordEditor } from './ChordEditor';
import { ChordSymbol } from './ChordSymbol';
import { Contour } from './Contour';

interface ProgressionViewProps {
  items: ProgressionItem[];
  setItems: (items: ProgressionItem[]) => void;
  musicalKey: MusicalKey;
  recording: boolean;
  setRecording: (on: boolean) => void;
  bpm: number;
  setBpm: (bpm: number) => void;
  loop: boolean;
  setLoop: (on: boolean) => void;
  player: { playing: boolean; step: number | null; play: (from?: number) => void; stop: () => void };
  /** Suggestions after the last chord. */
  nextUp: Suggestion[];
  /** Add a suggestion (the second click). */
  onTry: (s: Suggestion) => void;
  /** Hear a suggestion without adding it (the first click). */
  onHearNext: (s: Suggestion) => void;
  onSurprise: () => void;
  /** Share a link to this progression; resolves to what happened. */
  onShare: () => Promise<'shared' | 'copied' | 'failed'>;
  /** What the last "Surprise me" added. */
  surpriseNote: string | null;
  /** Beginner mode: hide theory labels on the contour. */
  simple?: boolean;
  undo: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
  /** Style picker shown above the "After X, try" row. */
  stylePicker?: React.ReactNode;
  onAudition: (item: ProgressionItem) => void;
  /** Play a few chords one after another (a chord with its neighbours). */
  onHearSequence: (items: ProgressionItem[]) => void;
  touch: boolean;
  saved: SavedProgression[];
  setSaved: (saved: SavedProgression[]) => void;
}

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Recorded chords: replay, reorder, save and export. */
export function ProgressionView(props: ProgressionViewProps) {
  const {
    items,
    setItems,
    musicalKey,
    recording,
    setRecording,
    bpm,
    setBpm,
    loop,
    setLoop,
    player,
    nextUp,
    onTry,
    onHearNext,
    stylePicker,
    undo,
    simple,
    onSurprise,
    onShare,
    surpriseNote,
    onAudition,
    onHearSequence,
    touch,
    saved,
    setSaved,
  } = props;
  // The chord picked to change. Cleared when the list no longer has it.
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked !== null && picked < items.length ? picked : null;
  // First click on a suggestion plays it; a second click on the same one adds it.
  const [trying, setTrying] = useState<string | null>(null);
  const lastItem = items.at(-1);
  const lastText = lastItem ? formatChord(lastItem.id, musicalKey).text : '';
  useEffect(() => setTrying(null), [lastText, items.length]);
  const change = (next: ProgressionItem[], at: number) => {
    setItems(next);
    setPicked(at);
    onHearSequence(inContext(next, at));
  };
  const [copied, setCopied] = useState(false);
  const text = progressionText(items, musicalKey);
  const last = items.at(-1);

  const exportMidi = () => {
    const file = writeMidiFile(items, { bpm, name: text });
    download(
      `${text.replace(/[^\w#♯♭ -]+/g, '').replace(/\s+/g, '-') || 'progression'}.mid`,
      file.slice().buffer,
      'audio/midi',
    );
  };
  const [shareState, setShareState] = useState<'idle' | 'shared' | 'copied' | 'failed'>('idle');
  const share = async () => {
    const result = await onShare();
    setShareState(result);
    setTimeout(() => setShareState('idle'), 2500);
  };
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      download('progression.txt', text, 'text/plain');
    }
  };
  const save = () => {
    const name = window.prompt('Name this progression', text);
    if (!name) return;
    const entry: SavedProgression = { name, key: musicalKey, items, savedAt: Date.now() };
    setSaved([entry, ...saved.filter((s) => s.name !== name)].slice(0, 50));
  };
  const load = (name: string) => {
    const entry = saved.find((s) => s.name === name);
    if (entry) {
      player.stop();
      setItems(entry.items);
    }
  };
  const remove = (name: string) => {
    if (window.confirm(`Delete “${name}”?`)) setSaved(saved.filter((s) => s.name !== name));
  };

  return (
    <section className="progression">
      <div className="prog-bar">
        <div className="prog-title">
          Your progression in {keyLabel(musicalKey)}
          <button
            type="button"
            className={`pill rec${recording ? ' on' : ''}`}
            onClick={() => setRecording(!recording)}
            title="When on, every chord you play is added"
          >
            <i className="cf-rec-dot" />
            {recording ? 'Recording' : 'Paused'}
          </button>
        </div>
        <div className="prog-controls">
          <button
            type="button"
            className="pill surprise"
            onClick={onSurprise}
            title="Add a good-sounding four-chord phrase in this key and style"
          >
            <span aria-hidden="true">✦</span> Surprise me
          </button>
          <span className="undo-group">
            <button
              type="button"
              className="pill icon"
              disabled={!undo.canUndo}
              onClick={undo.undo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M5 3L2 6l3 3M2.5 6H10a4 4 0 010 8H7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              Undo
            </button>
            <button
              type="button"
              className="pill icon"
              disabled={!undo.canRedo}
              onClick={undo.redo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              Redo
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M11 3l3 3-3 3M13.5 6H6a4 4 0 000 8h3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </span>
          <button
            type="button"
            className="pill"
            disabled={items.length === 0}
            onClick={() => (player.playing ? player.stop() : player.play())}
          >
            {player.playing ? (
              <svg width="12" height="12" aria-hidden="true">
                <rect x="1" y="1" width="10" height="10" fill="currentColor" />
              </svg>
            ) : (
              <svg width="12" height="14" aria-hidden="true">
                <path d="M1 1L11 7L1 13Z" fill="currentColor" />
              </svg>
            )}
            {player.playing ? 'Stop' : 'Play'}
          </button>
          <label className="pill toggle">
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
            Loop
          </label>
          <label className="pill bpm">
            <input
              type="number"
              min={40}
              max={220}
              value={bpm}
              onChange={(e) => setBpm(Math.max(40, Math.min(220, Number(e.target.value) || 90)))}
              aria-label="Tempo"
            />
            BPM
          </label>
          <button type="button" className="pill" disabled={items.length === 0} onClick={exportMidi}>
            Export MIDI
          </button>
          <button
            type="button"
            className="pill"
            disabled={items.length === 0}
            onClick={() => void share()}
            title="Copy a link that opens this progression"
          >
            {shareState === 'copied'
              ? 'Link copied'
              : shareState === 'shared'
                ? 'Shared'
                : shareState === 'failed'
                  ? 'Couldn’t copy'
                  : 'Share link'}
          </button>
          <button type="button" className="pill" disabled={items.length === 0} onClick={() => void copyText()}>
            {copied ? 'Copied' : 'Copy chords'}
          </button>
          <button type="button" className="pill" disabled={items.length === 0} onClick={save}>
            Save
          </button>
          {saved.length > 0 && (
            <label className="pill">
              <select value="" onChange={(e) => load(e.target.value)} aria-label="Load a saved progression">
                <option value="">Open saved…</option>
                {saved.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {saved.length > 0 && (
            <label className="pill">
              <select
                value=""
                onChange={(e) => e.target.value && remove(e.target.value)}
                aria-label="Delete a saved progression"
              >
                <option value="">Delete saved…</option>
                {saved.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className="pill"
            disabled={items.length === 0}
            onClick={() => {
              player.stop();
              setItems([]);
            }}
          >
            Clear
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="prog-empty">
          {recording
            ? 'Play some chords and they’ll appear here, ready to replay, reorder and save.'
            : 'Recording is paused. Turn it on, then play some chords.'}
          <br />
          <button type="button" className="pill surprise big" onClick={onSurprise}>
            <span aria-hidden="true">✦</span> Or let Chord finder surprise you
          </button>
        </p>
      ) : (
        <>
          {surpriseNote && (
            <p className="surprise-note">
              <span aria-hidden="true">✦</span> Added <b>{surpriseNote}</b>. Not quite right? Undo, or surprise me
              again.
            </p>
          )}
          <ChordChips
            items={items}
            musicalKey={musicalKey}
            playing={player.step}
            selected={selected}
            onSelect={(i) => {
              onAudition(items[i]!);
              setPicked(selected === i ? null : i);
            }}
            onRemove={(i) => {
              setItems(removeItem(items, i));
              setPicked(null);
            }}
            onMove={(from, to) => {
              setItems(moveItem(items, from, to));
              setPicked(selected === from ? to : null);
            }}
          />
          {selected !== null && (
            <ChordEditor
              item={items[selected]!}
              index={selected}
              count={items.length}
              musicalKey={musicalKey}
              touch={touch}
              onMove={(dir) => change(moveItem(items, selected, selected + dir), selected + dir)}
              onReplace={(item) => change(replaceItem(items, selected, item), selected)}
              onPreview={onAudition}
              onHearInPlace={() => onHearSequence(inContext(items, selected))}
              onRemove={() => {
                setItems(removeItem(items, selected));
                setPicked(null);
              }}
              onClose={() => setPicked(null)}
            />
          )}
          <div className="contour-scroll">
            <Contour
              chords={items.map((i) => i.id)}
              musicalKey={musicalKey}
              step={player.step}
              next={nextUp[0]?.id ?? null}
              simple={simple}
            />
          </div>
        </>
      )}

      {last && nextUp.length > 0 && stylePicker && <div className="prog-style">{stylePicker}</div>}
      {last && nextUp.length > 0 && (
        <div className="try-row">
          <span className="muted-inline">
            After {formatChord(last.id, musicalKey).text}, try ({touch ? 'tap' : 'click'} to hear, again to add)
          </span>
          {nextUp.slice(0, 4).map((s, i) => {
            const isTrying = trying === s.text;
            return (
              <button
                key={s.text}
                type="button"
                className={`pill try${i === 0 ? ' first' : ''}${isTrying ? ' trying' : ''}`}
                onClick={() => {
                  if (isTrying) {
                    setTrying(null);
                    onTry(s);
                  } else {
                    setTrying(s.text);
                    onHearNext(s);
                  }
                }}
                title={isTrying ? `Add ${s.text} to your chords` : `Hear ${s.text}`}
              >
                <ChordSymbol name={formatChord(s.id, musicalKey)} />
                <span className="try-why">{isTrying ? `${touch ? 'Tap' : 'Click'} again to add it` : s.reason}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
