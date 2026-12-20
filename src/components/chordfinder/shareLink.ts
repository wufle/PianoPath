/**
 * True when the address holds shared Chord finder chords (see music/chordfinder/share.ts),
 * so the app opens straight to them. Kept apart so the main bundle doesn't load the chord library.
 */
export const hasSharedProgression = (hash: string) => /^#(.*&)?p=/.test(hash);
