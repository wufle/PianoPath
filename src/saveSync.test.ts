import { describe, expect, it } from 'vitest';
import { makeSaveFile, readSaveFile } from './saveSync';

describe('save files', () => {
  it('reads back what it wrote', () => {
    const items = { 'pianopath.progress': '{"a":1}', 'pianopath.player.x.speed': '1' };
    expect(readSaveFile(makeSaveFile(items, 123))).toEqual(items);
  });

  it('reads the save file from this computer (no app marker)', () => {
    const text = JSON.stringify({ savedAt: 5, items: { 'pianopath.names': 'true' } });
    expect(readSaveFile(text)).toEqual({ 'pianopath.names': 'true' });
  });

  it('keeps only PianoPath text items', () => {
    const text = JSON.stringify({
      savedAt: 5,
      items: { 'pianopath.names': 'true', 'other.thing': 'x', 'pianopath.bad': 3 },
    });
    expect(readSaveFile(text)).toEqual({ 'pianopath.names': 'true' });
  });

  it('turns down anything that is not a save', () => {
    expect(readSaveFile('not json')).toBeNull();
    expect(readSaveFile('{}')).toBeNull();
    expect(readSaveFile('[]')).toBeNull();
    expect(readSaveFile(JSON.stringify({ savedAt: 1, items: null }))).toBeNull();
    expect(readSaveFile(JSON.stringify({ savedAt: 1, items: {} }))).toBeNull();
    expect(readSaveFile(JSON.stringify({ savedAt: 1, items: { 'x.y': 'z' } }))).toBeNull();
  });
});
