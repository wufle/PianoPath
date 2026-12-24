import { useState } from 'react';
import { synth } from '../audio/synth';
import {
  describeRange,
  midiToSong,
  parseMidi,
  suggestHands,
  type HandChoice,
  type ParsedMidi,
} from '../music/midiImport';
import type { Song } from '../music/song';
import { Icon } from './Icon';

interface Props {
  onSave: (song: Song) => void;
  onBack: () => void;
}

const CHOICES: { value: HandChoice; label: string }[] = [
  { value: 'R', label: 'Right hand' },
  { value: 'L', label: 'Left hand' },
  { value: 'split', label: 'Both (split at middle C)' },
  { value: 'skip', label: 'Leave out' },
];

/** Add a song from a .mid file. */
export function ImportSong({ onSave, onBack }: Props) {
  const [midi, setMidi] = useState<ParsedMidi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [hands, setHands] = useState<Record<string, HandChoice>>({});
  const [simplify, setSimplify] = useState(true);
  const [bpm, setBpm] = useState(100);
  const [dragging, setDragging] = useState(false);

  const load = async (file: File) => {
    setError(null);
    try {
      const m = parseMidi(new Uint8Array(await file.arrayBuffer()));
      if (m.parts.length === 0) throw new Error('No notes found in this file');
      setMidi(m);
      setTitle(m.title || file.name.replace(/\.midi?$/i, '').replace(/[_-]+/g, ' '));
      setHands(suggestHands(m.parts));
      setBpm(m.bpm);
    } catch (e) {
      setMidi(null);
      setError(e instanceof Error ? e.message : 'Couldn’t read this file');
    }
  };

  let preview: Song | null = null;
  let previewError: string | null = null;
  if (midi) {
    try {
      preview = midiToSong(midi, { id: 'preview', title, hands, simplify, bpm });
    } catch (e) {
      previewError = e instanceof Error ? e.message : String(e);
    }
  }

  const listen = () => {
    if (!preview) return;
    synth.unlock();
    synth.stopScheduled();
    const secPerBeat = 60 / preview.bpm;
    const t0 = synth.now() + 0.1;
    for (const n of preview.notes) {
      if (n.start > 16) break; // first few bars
      synth.playChord([n.midi], n.dur * secPerBeat * 0.95, t0 + n.start * secPerBeat, 75);
    }
  };

  const save = () => {
    if (!midi || !preview) return;
    synth.stopScheduled();
    const id = Math.random().toString(36).slice(2, 10);
    onSave(midiToSong(midi, { id, title, hands, simplify, bpm }));
  };

  return (
    <div className="settings import">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Add a song</h1>
      </header>

      <section>
        <h2>1. Choose a MIDI file</h2>
        <p className="muted">
          Many sheet-music shops sell songs with a MIDI download (look for &ldquo;.mid&rdquo;). Easy piano arrangements
          work best. The song is kept in this browser only.
        </p>
        <label
          className={`drop${dragging ? ' over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) void load(f);
          }}
        >
          <input
            type="file"
            accept=".mid,.midi,audio/midi,audio/x-midi"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = ''; // so the same file can be chosen again
            }}
          />
          <span className="drop-icon">
            <Icon name="upload" size={28} />
          </span>
          <strong>{midi ? 'Choose a different file' : 'Choose a .mid file'}</strong>
          <span className="muted">or drop it here</span>
        </label>
        {error && <p className="bad">{error}</p>}
      </section>

      {midi && (
        <>
          <section>
            <h2>2. Name it</h2>
            <input className="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
          </section>

          <section>
            <h2>3. Who plays what?</h2>
            <p className="muted">Each line is one instrument or hand from the file.</p>
            <div className="parts">
              {midi.parts.map((p) => (
                <div className="part" key={p.id}>
                  <div>
                    <strong>{p.name}</strong>
                    <span className="muted">
                      {' '}
                      · {p.notes.length} notes · {describeRange(p.notes)}
                    </span>
                  </div>
                  <select
                    value={hands[p.id] ?? 'skip'}
                    onChange={(e) => setHands({ ...hands, [p.id]: e.target.value as HandChoice })}
                  >
                    {CHOICES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <label className="chk">
              <input type="checkbox" checked={simplify} onChange={(e) => setSimplify(e.target.checked)} />
              Make it easier: one note at a time in each hand
            </label>
            <label className="slider">
              Tempo
              <input
                type="range"
                min={40}
                max={200}
                step={2}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
              />
              <span>{bpm} bpm</span>
            </label>
          </section>

          <section>
            {preview && (
              <p>
                <strong>{preview.notes.filter((n) => n.hand === 'R').length}</strong> right-hand notes ·{' '}
                <strong>{preview.notes.filter((n) => n.hand === 'L').length}</strong> left-hand notes ·{' '}
                {Math.round((preview.length / preview.bpm) * 60)} seconds
              </p>
            )}
            {previewError && <p className="bad">{previewError}</p>}
            <div className="row">
              <button className="btn ghost" onClick={listen} disabled={!preview}>
                <Icon name="ear" size={18} /> Listen
              </button>
              <button className="btn primary" onClick={save} disabled={!preview}>
                Save song <Icon name="check" size={18} />
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
