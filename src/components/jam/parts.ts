import type { Part } from '../../music/band/styles';
import type { IconName } from '../Icon';

/** The icon for each band member. */
export const PART_ICON: Record<Part, IconName> = {
  drums: 'drum',
  perc: 'shaker',
  bass: 'bass',
  guitar: 'guitar',
  keys: 'keyboard',
  strings: 'violin',
  horns: 'trumpet',
  sparkle: 'bell',
  singers: 'mic',
};
