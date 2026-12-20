/**
 * Share links: a progression packed into the URL hash, e.g.
 * #p=0maj7,9m7,2m7,77&k=C-major&s=jazz&t=90
 */
import { ChordType } from '@tonaljs/tonal';
import type { ChordId } from './chordName';
import { MAJOR_TONICS, MINOR_TONICS, type MusicalKey } from './key';
import { MAX_PROGRESSION } from './progression';
import { isStyleId, type StyleId } from './styles';

export interface SharedProgression {
  chords: ChordId[];
  key: MusicalKey | null;
  style?: StyleId;
  bpm?: number;
}

export function encodeShare(s: SharedProgression): string {
  const params = new URLSearchParams();
  // Each chord: root as one hex digit (0–b) then the chord type.
  params.set('p', s.chords.map((c) => c.rootPc.toString(16) + c.type).join(','));
  if (s.key) params.set('k', `${s.key.tonic}-${s.key.mode}`);
  if (s.style) params.set('s', s.style);
  if (s.bpm) params.set('t', String(s.bpm));
  return params.toString();
}

function parseKey(v: string | null): MusicalKey | null {
  if (!v) return null;
  const [tonic, mode] = v.split('-');
  if (mode === 'major' && (MAJOR_TONICS as readonly string[]).includes(tonic!)) return { tonic: tonic!, mode };
  if (mode === 'minor' && (MINOR_TONICS as readonly string[]).includes(tonic!)) return { tonic: tonic!, mode };
  return null;
}

/** Read a shared progression from a URL hash. Returns null if there isn't a valid one. */
export function decodeShare(hash: string): SharedProgression | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const p = params.get('p');
  if (!p) return null;
  const chords: ChordId[] = [];
  for (const token of p.split(',').slice(0, MAX_PROGRESSION)) {
    const rootPc = parseInt(token[0] ?? '', 16);
    const type = token.slice(1);
    if (!(rootPc >= 0 && rootPc < 12) || ChordType.get(type).empty) continue;
    chords.push({ rootPc, type });
  }
  if (chords.length === 0) return null;
  const style = params.get('s');
  const bpm = Number(params.get('t'));
  return {
    chords,
    key: parseKey(params.get('k')),
    ...(isStyleId(style) ? { style } : {}),
    ...(bpm >= 40 && bpm <= 220 ? { bpm } : {}),
  };
}
