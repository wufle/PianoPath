import type { ToneRole } from '../../music/chordfinder/detect';

/** CSS colour for each chord-tone role, matching the design tokens. */
export const ROLE_COLOURS: Record<ToneRole, string> = {
  root: 'var(--root)',
  third: 'var(--third)',
  fifth: 'var(--fifth)',
  seventh: 'var(--seventh)',
  extension: 'var(--ext)',
};
