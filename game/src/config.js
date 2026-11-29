// Every tuning number, stage and colour in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 636 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Seconds on the round clock, and rounds needed to take the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

/** Gravity, in pixels per second squared, pulling jumpers back down. */
export const GRAVITY = 2600;

/** How far apart the fighters stand when a round opens. */
export const SPAWN_GAP = 340;

/** The super meter: a full bar, and what a projectile costs to throw. */
export const METER_MAX = 100;
export const METER_SPECIAL_COST = 50;

/** Chip damage (a blocked hit) as a share of the move's damage. */
export const CHIP_SHARE = 0.15;

/** Freeze on a clean hit, and slow motion on a knockout, in seconds. */
export const HIT_STOP = 0.07;
export const KO_SLOWMO = 0.9;

/** How long the intro count, the round-end pause and the match-end hold last. */
export const INTRO_SECONDS = 2.4;
export const ROUND_END_SECONDS = 2.2;
export const MATCH_END_SECONDS = 3.0;

export const STAGES = [
  {
    id: 'forge',
    name: 'EMBER FORGE',
    tagline: 'Hammer sparks over molten steel',
    skyTop: '#1c0f16',
    skyMid: '#4a1f1a',
    skyLow: '#8a3b1d',
    sun: '#ffb347',
    far: '#3a1c22',
    near: '#241318',
    ground: '#2e1a14',
    groundLine: '#ff7a2f',
    accent: '#ff7a2f',
    prop: 'torches',
  },
  {
    id: 'rooftop',
    name: 'STORM ROOFTOP',
    tagline: 'Rain hammers the skyline',
    skyTop: '#0a1226',
    skyMid: '#16263f',
    skyLow: '#2c4a6b',
    sun: '#cfe6ff',
    far: '#101d33',
    near: '#0b1526',
    ground: '#131c2b',
    groundLine: '#7ec8ff',
    accent: '#7ec8ff',
    prop: 'rain',
  },
  {
    id: 'bazaar',
    name: 'NEON BAZAAR',
    tagline: 'Midnight market, electric air',
    skyTop: '#160a26',
    skyMid: '#2a1040',
    skyLow: '#4d1a5e',
    sun: '#ff5ce1',
    far: '#1d0f33',
    near: '#150a26',
    ground: '#1c1030',
    groundLine: '#ff5ce1',
    accent: '#39ffdc',
    prop: 'neon',
  },
];

export const PALETTE = {
  backdrop: '#0d0a12',
  panel: '#171224',
  panelEdge: '#3a2d55',
  text: '#f4eefc',
  muted: '#a89cc4',
  gold: '#ffb347',
  red: '#ff4d5e',
  blue: '#4db8ff',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Trebuchet MS", system-ui, sans-serif';
