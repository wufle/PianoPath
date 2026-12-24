import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../AppContext';
import { synth } from '../audio/synth';
import { markAppSounding, midiButtons } from '../input/bus';
import { computerKeyLabels } from '../input/useComputerKeys';
import { chordPitchClasses, formatChord, type ChordId } from '../music/chordfinder/chordName';
import { describeInKey, describeMoves, fifthsDistance } from '../music/chordfinder/describe';
import { detectChord } from '../music/chordfinder/detect';
import { chordQuality, romanNumeral, tonicPc } from '../music/chordfinder/harmony';
import {
  DEFAULT_KEY,
  keyLabel,
  MAJOR_TONICS,
  MINOR_TONICS,
  prettyAccidentals,
  spellPitchClass,
  type MusicalKey,
} from '../music/chordfinder/key';
import { guessKey } from '../music/chordfinder/keyGuess';
import { NO_LATCHED, tapKey, type Latched } from '../music/chordfinder/latch';
import { plainDescription, plainReason } from '../music/chordfinder/plain';
import {
  appendChord,
  isProgressionItem,
  MAX_PROGRESSION,
  progressionText,
  sameHarmony as sameChord,
  type ProgressionItem,
  type SavedProgression,
} from '../music/chordfinder/progression';
import { decodeShare, encodeShare, type SharedProgression } from '../music/chordfinder/share';
import { isStyleId, type StyleId } from '../music/chordfinder/styles';
import { suggestNext, type Suggestion } from '../music/chordfinder/suggest';
import { surprise, voiceProgression } from '../music/chordfinder/surprise';
import { keyboardWindow } from '../music/keyboardLayout';
import { closestVoicing, voiceMoves } from '../music/chordfinder/voicing';
import { noteNameWithOctave, pitchClass } from '../music/notes';
import { playerKey, usePersistentState } from '../usePersistentState';
import { useWindowWidth } from '../useWindowWidth';
import { ChordHeader } from './chordfinder/ChordHeader';
import { KeyPicker } from './chordfinder/KeyPicker';
import { PracticeView } from './chordfinder/PracticeView';
import { PreviewHeader } from './chordfinder/PreviewHeader';
import { ProgressionView } from './chordfinder/ProgressionView';
import { ROLE_COLOURS } from './chordfinder/roles';
import { StylePicker } from './chordfinder/StylePicker';
import { SuggestionList } from './chordfinder/SuggestionList';
import { usePlayer } from './chordfinder/usePlayer';
import { usePractice, type PracticeMode } from './chordfinder/usePractice';
import { useSettledNotes } from './chordfinder/useSettledNotes';
import { useUndoableState } from './chordfinder/useUndoableState';
import { cellKey, Wheel, type CellState } from './chordfinder/Wheel';
import { Icon } from './Icon';
import { Keyboard, type KeyMark } from './Keyboard';
import './chordfinder/chordfinder.css';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isKeyOrNull = (v: unknown): v is MusicalKey | null => {
  if (v === null) return true;
  if (typeof v !== 'object') return false;
  const k = v as MusicalKey;
  return (
    (k.mode === 'major' && (MAJOR_TONICS as readonly string[]).includes(k.tonic)) ||
    (k.mode === 'minor' && (MINOR_TONICS as readonly string[]).includes(k.tonic))
  );
};

const HISTORY_LENGTH = 16;
const STEP_WORDS = ['same root', 'one step', 'two steps', 'three steps', 'four steps', 'five steps', 'six steps'];

interface Preview {
  id: ChordId;
  reason?: string;
}

type View = 'explore' | 'progression' | 'practice';
const isView = (v: unknown): v is View => v === 'explore' || v === 'progression' || v === 'practice';
const isPracticeMode = (v: unknown): v is PracticeMode => v === 'own-pace' || v === 'in-time';
const isPracticeBpm = (v: unknown): v is number => typeof v === 'number' && v >= 40 && v <= 200;
const isItems = (v: unknown): v is ProgressionItem[] => Array.isArray(v) && v.every(isProgressionItem);
const isSaved = (v: unknown): v is SavedProgression[] =>
  Array.isArray(v) && v.every((s) => typeof s?.name === 'string' && isItems(s?.items));
const isBpm = (v: unknown): v is number => typeof v === 'number' && v >= 40 && v <= 220;

/**
 * Chord Finder: play a chord and see its name, then pick where to go next.
 * Was its own app (ChordFinder); its settings are now kept per player. The
 * first time, each player starts from what the old app had saved on this
 * device (`chordfinder.*`).
 */
export default function ChordFinder({ onBack }: { onBack: () => void }) {
  const { held, setKeysBase, touch, midi, playerId, sound } = useApp();
  // A Chord Finder setting for this player, starting from the old app's copy.
  const useSetting = <T,>(name: string, initial: T, isValid: (v: unknown) => v is T) =>
    usePersistentState(playerKey(playerId, `chordFinder.${name}`), initial, isValid, `chordfinder.${name}`);

  const [pickedKey, setPickedKey] = useSetting<MusicalKey | null>('key', null, isKeyOrNull);
  // Keys tapped on the screen stay down until tapped again (see latch.ts).
  const [latched, setLatched] = useState<Latched>(NO_LATCHED);
  const clicked = latched.notes;
  const [history, setHistory] = useState<ChordId[]>([]);
  const [lastChordNotes, setLastChordNotes] = useState<readonly number[]>([]);
  const [hovered, setHovered] = useState<Preview | null>(null);
  const [pinned, setPinned] = useState<Preview | null>(null);
  const [view, setView] = useSetting<View>('view', 'explore', isView);
  const progression = useUndoableState<ProgressionItem[]>(
    playerKey(playerId, 'chordFinder.progression'),
    [],
    isItems,
    'chordfinder.progression',
  );
  const items = progression.value;
  const setItems = progression.set;
  const [saved, setSaved] = useSetting<SavedProgression[]>('saved', [], isSaved);
  const [recording, setRecording] = useSetting('recording', true, isBool);
  const [bpm, setBpm] = useSetting('bpm', 90, isBpm);
  const [loop, setLoop] = useSetting('loop', true, isBool);
  const [style, setStyle] = useSetting<StyleId>('style', 'pop', isStyleId);
  const [simple, setSimple] = useSetting('beginner', true, isBool);
  const player = usePlayer(items, bpm, loop);

  // ---- keyboard on screen ----
  const width = useWindowWidth();
  const octaves = width >= 1100 ? 4 : width >= 760 ? 3 : 2;
  const [shift, setShift] = useState(0);
  const keyWindow = keyboardWindow(octaves, shift);
  const { low, high } = keyWindow;
  useEffect(() => setKeysBase(keyWindow.base), [keyWindow.base, setKeysBase]);
  const hints = !touch && midi.devices.length === 0 ? computerKeyLabels(keyWindow.base) : undefined;

  // ---- toasts, and the keyboard's extra buttons pausing recording ----
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };
  const toggleRecording = useCallback(() => {
    setRecording((r) => {
      showToast(r ? 'Recording paused' : 'Recording');
      return !r;
    });
  }, [setRecording]);
  useEffect(() => midiButtons.on(toggleRecording), [toggleRecording]);

  // Tapping keys on the screen turns them on and off, so you can build a chord one key at a time.
  const toggleClicked = (note: number) => {
    const next = tapKey(latched, note, performance.now());
    if (next.notes.has(note) && sound.soundOn) {
      synth.unlock();
      synth.pluck(note);
      markAppSounding(note, 0.6);
    }
    setLatched(next);
  };
  const letGo = () => setLatched(NO_LATCHED);

  const sounding = useMemo(() => [...new Set([...held, ...clicked])].sort((a, b) => a - b), [held, clicked]);
  const settled = useSettledNotes(sounding);

  // ---- key ----
  const guess = useMemo(() => guessKey(history), [history]);
  const key = pickedKey ?? guess?.key ?? DEFAULT_KEY;

  // ---- detection ----
  const liveDetection = useMemo(() => detectChord(settled, key), [settled, key]);
  useEffect(() => {
    if (liveDetection.kind !== 'chord') return;
    setLastChordNotes(settled);
    const id = liveDetection.id;
    setHistory((h) => {
      const last = h.at(-1);
      if (last && last.rootPc === id.rootPc && last.type === id.type) return h;
      return [...h, { rootPc: id.rootPc, type: id.type }].slice(-HISTORY_LENGTH);
    });
    // Playing the previewed chord completes the preview.
    setPinned((p) => (p && sameChord(p.id, id) ? null : p));
    if (recording && view !== 'practice')
      setItems((prev) =>
        appendChord(prev, { id: { rootPc: id.rootPc, type: id.type, bassPc: id.bassPc ?? null }, notes: [...settled] }),
      );
    // Record once per settled chord, not when the key (and so the spelling) changes.
  }, [settled]);

  const live = settled.length > 0;
  const shown = live ? liveDetection : detectChord(lastChordNotes, key);
  const current = shown.kind === 'chord' ? shown : null;

  // ---- notes the app is playing (progression playback, or a chord you clicked to hear) ----
  const [flash, setFlash] = useState<readonly number[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashNotes = (notes: readonly number[], ms = 1200) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(notes);
    flashTimer.current = setTimeout(() => setFlash([]), ms);
  };
  const playingItem = player.step !== null ? items[player.step] : undefined;
  const appNotes = playingItem?.notes ?? flash;

  // Colour keys by chord-tone role: yours as soon as they're pressed, then the app's.
  const keyColours = useMemo(() => {
    const map = new Map<number, string>();
    const colour = (notes: readonly number[]) => {
      const d = detectChord(notes, key);
      for (const n of notes) {
        const tone = d.kind === 'chord' ? d.tones.find((t) => t.pc === pitchClass(n)) : undefined;
        map.set(n, tone ? ROLE_COLOURS[tone.role] : 'var(--root)');
      }
    };
    colour(appNotes);
    colour(sounding);
    return map;
  }, [sounding, appNotes, key]);

  // ---- practice ----
  const [practiceMode, setPracticeMode] = useSetting<PracticeMode>('practiceMode', 'own-pace', isPracticeMode);
  const [practiceBpm, setPracticeBpm] = useSetting('practiceBpm', 60, isPracticeBpm);
  const [practiceClicks, setPracticeClicks] = useSetting('practiceClicks', true, isBool);
  const practice = usePractice({
    items,
    sounding,
    settled,
    active: view === 'practice',
    mode: practiceMode,
    bpm: practiceBpm,
    setBpm: setPracticeBpm,
    clicks: practiceClicks && sound.soundOn,
    onHit: letGo,
  });

  // ---- suggestions ----
  // Beginner mode swaps theory reasons for plain English.
  const plainify = (list: Suggestion[], from: ChordId) =>
    simple ? list.map((s) => ({ ...s, reason: plainReason(key, from, s) })) : list;
  const currentId = current ? `${current.id.rootPc}:${current.id.type}` : '';
  const suggestions = useMemo(
    () => (current ? plainify(suggestNext(current.id, key, style), current.id) : []),
    [currentId, key, style, simple], // current is rebuilt each render; its identity is root + type
  );

  // ---- preview ----
  const preview = hovered ?? pinned;
  const voicingBasis = sounding.length > 0 ? sounding : lastChordNotes;
  const previewNotes = useMemo(
    () => (preview ? closestVoicing(voicingBasis, chordPitchClasses(preview.id)) : []),
    [preview, voicingBasis],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(null);
        setHovered(null);
        setLatched(NO_LATCHED);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const audition = (notes: readonly number[]) => {
    if (!sound.soundOn) return;
    synth.unlock();
    synth.stopScheduled();
    synth.playChord(notes);
    notes.forEach((n) => markAppSounding(n, 1.2));
  };
  // Ctrl/Cmd+Z undoes progression edits; Ctrl+Shift+Z or Ctrl+Y redoes.
  const { undo, redo } = progression;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA'))
        return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) undo();
      else if ((k === 'z' && e.shiftKey) || k === 'y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const pickSuggestion = (s: Suggestion) => {
    const unpin = pinned && sameChord(pinned.id, s.id) && pinned.id.type === s.id.type;
    setPinned(unpin ? null : { id: s.id, reason: s.reason });
    if (!unpin) audition(closestVoicing(voicingBasis, chordPitchClasses(s.id)));
  };
  const pickWheel = (id: ChordId) => {
    const fromList = suggestions.find((s) => sameChord(s.id, id));
    const target = fromList?.id ?? id;
    setPinned(fromList ? { id: fromList.id, reason: fromList.reason } : { id });
    audition(closestVoicing(voicingBasis, chordPitchClasses(target)));
  };

  // ---- progression ----
  const lastItem = items.at(-1);
  const lastItemId = lastItem ? `${lastItem.id.rootPc}:${lastItem.id.type}` : '';
  const nextUp = useMemo(
    () => (lastItem ? plainify(suggestNext(lastItem.id, key, style), lastItem.id) : []),
    [lastItemId, key, style, simple], // identity of the last chord is root + type
  );
  // "Surprise me": add a good-sounding four-chord phrase and play it.
  const [surpriseNote, setSurpriseNote] = useState<string | null>(null);
  const lastSurprise = useRef<string | undefined>(undefined);

  // ---- share links ----
  const shareLink = async (): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> => {
    const hash = encodeShare({ chords: items.map((i) => i.id), key: pickedKey ?? key, style, bpm });
    const url = `${location.origin}${location.pathname}#${hash}`;
    const text = progressionText(items, key);
    try {
      if (touch && navigator.share) {
        await navigator.share({ title: 'PianoPath chords', text, url });
        return 'shared';
      }
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch (e) {
      // Closing the share box without sharing isn't a failure.
      return e instanceof DOMException && e.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  };

  // Opening a shared link: load it straight away if there's nothing to lose, else ask.
  const [incoming, setIncoming] = useState<SharedProgression | null>(null);
  const openShared = (shared: SharedProgression) => {
    player.stop();
    setItems(voiceProgression(shared.chords));
    if (shared.key) setPickedKey(shared.key);
    if (shared.style) setStyle(shared.style);
    if (shared.bpm) setBpm(shared.bpm);
    setView('progression');
    setIncoming(null);
  };
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    const check = () => {
      const shared = decodeShare(location.hash);
      if (!shared) return;
      window.history.replaceState(null, '', location.pathname + location.search);
      if (itemsRef.current.length === 0) openShared(shared);
      else setIncoming(shared);
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []); // run once; reads the latest items through a ref

  const surpriseMe = () => {
    const s = surprise(key, style, items.at(-1), Math.random, lastSurprise.current);
    lastSurprise.current = s.name;
    const next = [...items, ...s.items].slice(-MAX_PROGRESSION);
    setItems(next);
    setSurpriseNote(`${s.name}: ${s.items.map((i) => formatChord(i.id, key).text).join(' ')}`);
    if (sound.soundOn) player.play(next.length - s.items.length, next);
  };

  // A chord with its neighbours, two beats each, so you hear how it fits.
  const hearSequence = (list: readonly ProgressionItem[]) => {
    if (!sound.soundOn || list.length === 0) return;
    player.stop();
    synth.unlock();
    const step = (60 / bpm) * 2;
    const start = synth.now() + 0.05;
    list.forEach((item, k) => {
      synth.playChord(item.notes, step * 0.92, start + k * step);
      item.notes.forEach((n) => markAppSounding(n, (k + 1) * step));
    });
  };

  const suggestionNotes = (s: Suggestion) => closestVoicing(lastItem?.notes ?? [], chordPitchClasses(s.id));
  // First click on an "After X, try" chord: just hear it.
  const hearNext = (s: Suggestion) => {
    const notes = suggestionNotes(s);
    player.stop();
    audition(notes);
    flashNotes(notes);
  };
  const tryNext = (s: Suggestion) => {
    const notes = suggestionNotes(s);
    setItems((prev) => appendChord(prev, { id: s.id, notes }));
    audition(notes);
    flashNotes(notes);
  };

  // ---- wheel ----
  const wheelStates = useMemo(() => {
    const m = new Map<string, CellState>();
    const set = (id: ChordId, st: CellState) => {
      const k = cellKey(id);
      if (k) m.set(k, st);
    };
    suggestions
      .filter((s) => s.tag !== 'tension' && s.tag !== 'colour')
      .slice(0, 5)
      .forEach((s) => set(s.id, chordQuality(s.id.type) === 'minor' ? 'near' : 'strong'));
    if (current) set(current.id, 'current');
    set({ rootPc: tonicPc(key), type: key.mode === 'major' ? 'M' : 'm' }, 'home');
    if (preview) set(preview.id, 'target');
    return m;
  }, [suggestions, current, key, preview]);

  const previewName = preview ? formatChord(preview.id, key) : null;
  const centre: [string, string] =
    preview && current
      ? [
          `${current.name.text} to ${previewName!.text}`,
          STEP_WORDS[fifthsDistance(current.id.rootPc, preview.id.rootPc)]!,
        ]
      : ['Key of', keyLabel(key)];

  const top = suggestions[0];
  const beginnerTip = preview
    ? `The glowing keys show where your fingers go. Play them to hear ${previewName?.text ?? 'it'}.`
    : top
      ? `Not sure? Try ${top.text}. ${touch ? 'Tap' : 'Point at'} it to see which keys to press, then play it.`
      : 'Tip: press three or more keys at once to make a chord. Try C, E and G together.';

  // ---- keys on screen: what's sounding, and what to play next ----
  const spellMidi = (n: number) => prettyAccidentals(spellPitchClass(n, key));
  const marks = useMemo(() => {
    const m = new Map<number, KeyMark>();
    if (view === 'practice') {
      for (const n of sounding) m.set(n, { fill: 'var(--root)' });
      for (const n of practice.live?.correct ?? []) m.set(n, { fill: 'var(--third)' });
      for (const n of practice.live?.wrong ?? []) m.set(n, { fill: 'var(--wrong)' });
      for (const n of practice.targetNotes) m.set(n, { ...m.get(n), ring: 'var(--seventh)' });
      return m;
    }
    for (const [n, fill] of keyColours) m.set(n, { fill });
    if (view === 'explore') for (const n of previewNotes) m.set(n, { ...m.get(n), ring: 'var(--seventh)' });
    return m;
  }, [view, sounding, practice.live, practice.targetNotes, keyColours, previewNotes]);

  // Only warn about keys the player is pressing; the app's own low bass notes don't need moving to.
  const outOfRange = sounding.filter((n) => n < low || n > high);
  const selectedText = pinned ? formatChord(pinned.id, key).text : null;

  return (
    <div className="cf free">
      <header className="lesson-head">
        <button className="icon-btn" onClick={onBack}>
          <Icon name="back" size={20} />
          <span>Back</span>
        </button>
        <h1>Chord finder</h1>
        <nav className="tabs" aria-label="View">
          <button type="button" className={view === 'explore' ? 'active' : ''} onClick={() => setView('explore')}>
            Explore
          </button>
          <button
            type="button"
            className={view === 'progression' ? 'active' : ''}
            onClick={() => setView('progression')}
          >
            My chords{items.length > 0 && <span className="cf-count">{items.length}</span>}
            {recording && <i className="cf-rec-dot small" aria-label="recording" />}
          </button>
          <button type="button" className={view === 'practice' ? 'active' : ''} onClick={() => setView('practice')}>
            Practice
          </button>
        </nav>
        <span className="spacer" />
        <label className="pill toggle" title="Explain chords in plain words instead of music theory">
          <input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} />
          Simple words
        </label>
        <KeyPicker current={key} picked={pickedKey} source={guess ? 'detected' : 'default'} onPick={setPickedKey} />
      </header>

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {incoming && (
        <div className="share-banner" role="dialog" aria-label="Shared chords">
          <span>
            Someone shared some chords with you:{' '}
            <b>{incoming.chords.map((c) => formatChord(c, incoming.key ?? key).text).join(' ')}</b>
          </span>
          <button type="button" className="pill surprise" onClick={() => openShared(incoming)}>
            Open them
          </button>
          <button type="button" className="pill" onClick={() => setIncoming(null)}>
            No thanks
          </button>
          <span className="muted-inline small">This replaces your chords (Undo brings them back).</span>
        </div>
      )}

      <div className="cf-body">
        {view === 'practice' ? (
          <PracticeView
            items={items}
            musicalKey={key}
            practice={practice}
            mode={practiceMode}
            setMode={setPracticeMode}
            bpm={practiceBpm}
            setBpm={setPracticeBpm}
            clicks={practiceClicks}
            setClicks={setPracticeClicks}
            onHear={audition}
            onSurprise={surpriseMe}
            onGoToProgression={() => setView('progression')}
            touch={touch}
          />
        ) : view === 'progression' ? (
          <ProgressionView
            items={items}
            setItems={setItems}
            musicalKey={key}
            recording={recording}
            setRecording={setRecording}
            bpm={bpm}
            setBpm={setBpm}
            loop={loop}
            setLoop={setLoop}
            player={player}
            nextUp={nextUp}
            onSurprise={surpriseMe}
            onShare={shareLink}
            surpriseNote={surpriseNote}
            simple={simple}
            onTry={tryNext}
            onHearNext={hearNext}
            undo={progression}
            stylePicker={<StylePicker value={style} onChange={setStyle} />}
            onAudition={(item) => {
              player.stop(); // so the chord you picked isn't lost under the playback
              audition(item.notes);
              flashNotes(item.notes);
            }}
            onHearSequence={hearSequence}
            touch={touch}
            saved={saved}
            setSaved={setSaved}
          />
        ) : (
          <main className="cf-stage">
            <div className="wheel-col">
              <Wheel musicalKey={key} states={wheelStates} centre={centre} size={400} onPick={pickWheel} />
            </div>
            <div className="info">
              {preview && previewName ? (
                <PreviewHeader
                  from={current?.name ?? null}
                  to={previewName}
                  reason={
                    preview.reason ?? (simple ? plainDescription(key, preview.id) : describeInKey(key, preview.id))
                  }
                  moves={voicingBasis.length > 0 ? describeMoves(voiceMoves(voicingBasis, previewNotes), key) : []}
                />
              ) : (
                <ChordHeader detection={shown} musicalKey={key} live={live} simple={simple} />
              )}
              <StylePicker value={style} onChange={setStyle} />
              <div className="next-label">
                Where to go next
                {current && !simple && (
                  <span className="roman-current">
                    {romanNumeral(key, current.id)} in {keyLabel(key)}
                  </span>
                )}
              </div>
              <SuggestionList
                suggestions={suggestions}
                simple={simple}
                musicalKey={key}
                selected={selectedText}
                onHover={(s) => setHovered(s ? { id: s.id, reason: s.reason } : null)}
                onSelect={pickSuggestion}
              />
              {simple && <p className="cf-tip">{beginnerTip}</p>}
            </div>
          </main>
        )}
      </div>

      <div className="kb-legend">
        {clicked.size > 0 && (
          <button type="button" className="pill let-go" onClick={letGo}>
            <Icon name="close" size={16} />
            Let go of {clicked.size === 1 ? 'the key' : `all ${clicked.size} keys`} you tapped
          </button>
        )}
        {view === 'explore' && preview && previewName ? (
          <>
            <span>
              <i className="dot" style={{ background: 'var(--root)' }} />
              Holding now
            </span>
            <span>
              <i className="dot dashed" />
              Play next
            </span>
            <span className="right">
              Play {previewName.text} {recording ? 'to add it to your chords' : 'to move on'}
              {pinned && !touch ? ' · Esc to close' : ''}
            </span>
          </>
        ) : (
          <>
            {playingItem && (
              <span className="now-playing">
                <Icon name="play" size={12} />
                Playing <b>{formatChord(playingItem.id, key).text}</b>
                <span className="muted-inline">
                  {' '}
                  {player.step! + 1} of {items.length} · {appNotes.map(spellMidi).join(' ')}
                </span>
              </span>
            )}
            {outOfRange.length > 0 && (
              <span className="warn">
                {outOfRange.map(noteNameWithOctave).join(', ')} {outOfRange.length === 1 ? 'is' : 'are'} off the screen.
                Press Lower or Higher to move the keys.
              </span>
            )}
          </>
        )}
        <span className="octave-shift">
          <button
            className="btn small ghost"
            onClick={() => setShift(keyWindow.shift - 1)}
            disabled={!keyWindow.canLower}
          >
            <Icon name="back" size={18} /> Lower
          </button>
          <button
            className="btn small ghost"
            onClick={() => setShift(keyWindow.shift + 1)}
            disabled={!keyWindow.canHigher}
          >
            Higher <Icon name="next" size={18} />
          </button>
        </span>
      </div>

      <Keyboard
        low={low}
        high={high}
        marks={marks}
        names
        hints={hints}
        label={spellMidi}
        onTap={toggleClicked}
        className="free-kb"
      />
    </div>
  );
}
