// Ridge Runner — every tuning number and colour in one place.
// The world is metres, the sky is up (+Y), and the course runs from the
// airstrip in the south (z = +900) north into the mountains (z = -1100).

export const STEP = 1 / 60;

export const WORLD = {
  size: 2800,
  segments: 150,
  seaLevel: 16,
  snowLine: 235,
  rockLine: 165,
};

export const RUNWAY = {
  x: 0,
  z: 900,
  elevation: 42,
  length: 320,
  width: 26,
  heading: Math.PI, // runway points north: -Z
};

// Waypoints of the valley course, from the airstrip north. Rings sit above
// the legs between consecutive waypoints.
export const COURSE = [
  { x: 0, z: 900, alt: 70 },
  { x: -60, z: 620, alt: 95 },
  { x: 140, z: 380, alt: 120 },
  { x: 320, z: 140, alt: 150 },
  { x: 240, z: -140, alt: 175 },
  { x: -40, z: -380, alt: 200 },
  { x: -320, z: -560, alt: 215 },
  { x: -420, z: -820, alt: 195 },
  { x: -180, z: -1020, alt: 170 },
  { x: 120, z: -1120, alt: 150 },
];

export const RING_COUNT = 9;
export const RING_RADIUS = 16;

export const PLANE = {
  maxSpeed: 58, // m/s at full throttle, level
  minSpeed: 16, // below this the wing stops flying
  climbRate: 9,
  rollRate: 1.9, // rad/s
  pitchRate: 1.1,
  turnRate: 0.55, // heading rad/s at full bank and speed
  accel: 7,
  drag: 0.35,
  crashSpeed: 34, // hitting terrain faster than this is a hard crash
};

export const FUEL = {
  start: 100,
  drainPerSecond: 0.55, // at full throttle, plus a small base drain
  baseDrain: 0.06,
  ringBonus: 22,
};

export const SCORE = {
  ring: 100,
  landing: 500,
  fuelBonusPerPoint: 5,
  parSeconds: 150,
  timeBonusPerSecond: 2,
};

export const PALETTE = {
  skyTop: 0x2f6fb4,
  skyHorizon: 0xbfe3f2,
  fog: 0xcfe6f2,
  grass: 0x5d8a4a,
  meadow: 0x7ba24f,
  rock: 0x8a7f74,
  snow: 0xf2f5f7,
  sand: 0xcbb98a,
  water: 0x2f7fb8,
  runway: 0x3a3f46,
  planeCream: 0xf3ead2,
  planeRed: 0xc23b2e,
  planeTeal: 0x1f7a6d,
  ring: 0xffb020,
  ringNext: 0x37e08a,
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'ridge-runner.best';
export const MUTE_KEY = 'ridge-runner.muted';
