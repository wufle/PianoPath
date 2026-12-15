/**
 * Skins. Each one sets the CSS variables the stylesheet uses, plus the colour
 * for each course unit. Left/right hand colours stay the same in every skin
 * because children learn them as "blue = right, orange = left".
 */
export interface Theme {
  id: string;
  name: string;
  dark: boolean;
  /** One colour per unit, in course order. */
  units: string[];
  vars: {
    paper: string;
    card: string;
    sunken: string;
    ink: string;
    'ink-2': string;
    muted: string;
    line: string;
    primary: string;
    'on-primary': string;
    /** Frame around the keys and the logo. */
    'kb-frame': string;
    'stage-top': string;
    stage: string;
    'stage-glow': string;
    /** Extra background layer for the falling-notes stage (e.g. stars). */
    'stage-pattern': string;
  };
}

const NONE = 'linear-gradient(transparent, transparent)';
const STARS =
  'radial-gradient(1.5px 1.5px at 12% 18%, #fff9 50%, transparent 51%), radial-gradient(1px 1px at 32% 62%, #fff8 50%, transparent 51%), radial-gradient(1.5px 1.5px at 58% 28%, #fffa 50%, transparent 51%), radial-gradient(1px 1px at 78% 72%, #fff7 50%, transparent 51%), radial-gradient(2px 2px at 88% 14%, #fffb 50%, transparent 51%), radial-gradient(1px 1px at 45% 85%, #fff6 50%, transparent 51%), radial-gradient(1.5px 1.5px at 6% 78%, #fff8 50%, transparent 51%)';
const BUBBLES =
  'radial-gradient(circle at 15% 70%, #ffffff14 0 14px, transparent 15px), radial-gradient(circle at 70% 30%, #ffffff10 0 22px, transparent 23px), radial-gradient(circle at 85% 80%, #ffffff12 0 9px, transparent 10px), radial-gradient(circle at 40% 20%, #ffffff0d 0 11px, transparent 12px)';
const LEAVES =
  'radial-gradient(ellipse 60px 26px at 8% 12%, #7fd36a22 50%, transparent 51%), radial-gradient(ellipse 70px 30px at 92% 22%, #7fd36a1c 50%, transparent 51%), radial-gradient(ellipse 50px 22px at 85% 88%, #7fd36a18 50%, transparent 51%)';
const HEARTS =
  'radial-gradient(circle at 20% 25%, #ff9ec41a 0 10px, transparent 11px), radial-gradient(circle at 75% 60%, #c9a7ff18 0 16px, transparent 17px), radial-gradient(circle at 45% 85%, #ff9ec414 0 8px, transparent 9px)';

export const THEMES: Theme[] = [
  {
    id: 'paper',
    name: 'Sunshine',
    dark: false,
    units: ['#FFC23D', '#5AB8FF', '#FF8A3D', '#2FC59E', '#FF7AA2', '#A98BFF'],
    vars: {
      paper: '#FBF8F3',
      card: '#FFFFFF',
      sunken: '#F3EEE6',
      ink: '#1B1F3B',
      'ink-2': '#4A4F6E',
      muted: '#8A8FA8',
      line: '#EBE4D8',
      primary: '#1B1F3B',
      'on-primary': '#FFFFFF',
      'kb-frame': '#1B1F3B',
      'stage-top': '#11152B',
      stage: '#161A33',
      'stage-glow': '#2C3466',
      'stage-pattern': NONE,
    },
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum',
    dark: false,
    units: ['#FF9EC4', '#C9A7FF', '#FFB38A', '#7FDCC6', '#FFD86B', '#8FC8FF'],
    vars: {
      paper: '#FFF2F7',
      card: '#FFFFFF',
      sunken: '#FFE3EE',
      ink: '#3B1036',
      'ink-2': '#6E3A66',
      muted: '#B07AA6',
      line: '#F7D3E2',
      primary: '#E0457E',
      'on-primary': '#FFFFFF',
      'kb-frame': '#4A1544',
      'stage-top': '#22091F',
      stage: '#2E0E2B',
      'stage-glow': '#6B2A5E',
      'stage-pattern': HEARTS,
    },
  },
  {
    id: 'ocean',
    name: 'Ocean',
    dark: false,
    units: ['#58D3C9', '#4FA8FF', '#FFB547', '#7BD88F', '#FF8F7A', '#9C8CFF'],
    vars: {
      paper: '#EEF7F8',
      card: '#FFFFFF',
      sunken: '#DCEEF0',
      ink: '#0E3240',
      'ink-2': '#2F5D6B',
      muted: '#6F96A1',
      line: '#CBE4E7',
      primary: '#0E7C86',
      'on-primary': '#FFFFFF',
      'kb-frame': '#0B2A36',
      'stage-top': '#031923',
      stage: '#062433',
      'stage-glow': '#0E5468',
      'stage-pattern': BUBBLES,
    },
  },
  {
    id: 'jungle',
    name: 'Jungle',
    dark: false,
    units: ['#9BD45B', '#F7C548', '#F28A3C', '#5CC2A8', '#E46B6B', '#7DB7E8'],
    vars: {
      paper: '#F3F6EA',
      card: '#FFFEF8',
      sunken: '#E5EBD4',
      ink: '#1F3318',
      'ink-2': '#4B6340',
      muted: '#87997A',
      line: '#D8E0C3',
      primary: '#2F7A3B',
      'on-primary': '#FFFFFF',
      'kb-frame': '#1C2E16',
      'stage-top': '#0A1A0C',
      stage: '#0F2412',
      'stage-glow': '#2A5A2A',
      'stage-pattern': LEAVES,
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    dark: true,
    units: ['#FFC23D', '#5AB8FF', '#FF8A3D', '#2FC59E', '#FF7AA2', '#A98BFF'],
    vars: {
      paper: '#12152B',
      card: '#1C2142',
      sunken: '#262C55',
      ink: '#F3F1FF',
      'ink-2': '#C5C8E8',
      muted: '#8D92B8',
      line: '#30376A',
      primary: '#FFC23D',
      'on-primary': '#1B1F3B',
      'kb-frame': '#080A18',
      'stage-top': '#07091A',
      stage: '#0C0F24',
      'stage-glow': '#232A5C',
      'stage-pattern': NONE,
    },
  },
  {
    id: 'space',
    name: 'Space',
    dark: true,
    units: ['#FFD166', '#5EEAD4', '#F472B6', '#60A5FA', '#A3E635', '#FB923C'],
    vars: {
      paper: '#0D0B1F',
      card: '#1A1636',
      sunken: '#252048',
      ink: '#F5F3FF',
      'ink-2': '#C9C3F0',
      muted: '#8C84C0',
      line: '#312A5E',
      primary: '#8B7BFF',
      'on-primary': '#FFFFFF',
      'kb-frame': '#05040F',
      'stage-top': '#04030C',
      stage: '#0A0820',
      'stage-glow': '#3B2A7A',
      'stage-pattern': STARS,
    },
  },
];

export const DEFAULT_THEME = THEMES[0]!;

export function getTheme(id: string | undefined): Theme {
  return THEMES.find((t) => t.id === id) ?? DEFAULT_THEME;
}

/** Put a theme's variables on the page. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme.vars)) root.style.setProperty(`--${k}`, v);
  root.style.colorScheme = theme.dark ? 'dark' : 'light';
  root.dataset.theme = theme.id;
  root.dataset.dark = theme.dark ? 'true' : 'false';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.vars.paper);
}
