import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('stylesheets', () => {
  // An unclosed block hides every rule after it inside it (a merge once left
  // Note Invaders' styles inside a reduced-motion block, so they never applied).
  it.each([
    'src/styles.css',
    'src/components/chordfinder/chordfinder.css',
    'src/components/trainDriver.css',
    'src/components/chef/chef.css',
    'src/components/frog/frog.css',
    'src/components/ghosthouse/ghosthouse.css',
    'src/components/parrot/parrot.css',
    'src/components/invaders.css',
  ])('%s closes every block', (path) => {
    const css = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    for (const ch of css) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
  });
});
