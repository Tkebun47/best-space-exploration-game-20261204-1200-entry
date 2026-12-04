// STARFALL EXPEDITION — every tuning number, colour and world fact in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. The star map fits the whole
// field: the ship, every planet and the log panel are all visible at once.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many survey sites complete the mission. */
export const SITES_TOTAL = 8;

/** Scan range beyond a planet's edge, in pixels. */
export const SCAN_RANGE = 78;

/** Seconds a scan takes once it starts. */
export const SCAN_SECONDS = 1.6;

/** Seconds docking at Haven takes to refuel the ship to full. */
export const REFUEL_SECONDS = 2.0;

/** The survey ship: speeds are px/s, fuel is a 0-100 tank. */
export const SHIP = {
  radius: 13,
  thrust: 165,
  turnRate: 3.4,
  maxSpeed: 265,
  drag: 0.32,
  thrustFuelPerSecond: 1.15,
  scanFuelCost: 6,
  hull: 100,
  fuel: 100,
};

/** Fuel caches drifting in open space: +fuel each when flown through. */
export const FUEL_CACHE = { radius: 14, fuel: 28 };

/** Asteroid fields: drifting rocks that damage the hull on impact. */
export const ASTEROID = { hitDamage: 8, bounce: 120, invulnerableSeconds: 1.5 };

/** Solar flares: the first warning comes this far into a run, then every interval. */
export const FLARE = {
  firstAtSeconds: 55,
  intervalSeconds: 48,
  warningSeconds: 5,
  durationSeconds: 6,
  hullDamagePerSecond: 1.5,
  shelterRadiusFactor: 2.6,
};

/** The eight survey sites of the Shattered Belt. `yield` is the minerals a scan
 *  pays; `blurb` is the one line the discovery log records for it. */
export const SITES = [
  {
    id: 'haven', name: 'HAVEN STATION', kind: 'station', x: 128, y: 372, radius: 34,
    color: '#ffd166', dark: '#8a6d1f', glow: '#ffdf8a', yield: 0,
    blurb: 'Home port. Dock here (E) to refuel — the Belt is surveyed from Haven outward.',
  },
  {
    id: 'emberfall', name: 'EMBERFALL', kind: 'desert', x: 330, y: 168, radius: 46,
    color: '#e2725b', dark: '#7c2f1d', glow: '#ffb199', yield: 22,
    blurb: 'A desert world of cooling lava seas. Glass dunes glitter where the crust cracked.',
  },
  {
    id: 'frostbite', name: 'FROSTBITE', kind: 'ice', x: 566, y: 118, radius: 38,
    color: '#a8d8ea', dark: '#3d6e84', glow: '#d6f2ff', yield: 18,
    blurb: 'An ice moon split by a frozen ocean. Something glows beneath the shelf ice.',
  },
  {
    id: 'vagrant', name: 'SS VAGRANT', kind: 'derelict', x: 800, y: 176, radius: 30,
    color: '#b8b0a4', dark: '#5c564c', glow: '#e8e2d4', yield: 26,
    blurb: 'A derelict colony ship, dark for forty years. Its survey logs are still aboard.',
  },
  {
    id: 'goliath', name: 'GOLIATH', kind: 'gas', x: 872, y: 470, radius: 62,
    color: '#d9a05b', dark: '#7a4d1f', glow: '#ffd9a0', yield: 20,
    blurb: 'A banded gas giant. Storms the size of continents roll across its face.',
  },
  {
    id: 'shattered', name: 'SHATTERED BELT', kind: 'belt', x: 610, y: 560, radius: 52,
    color: '#9b8fa8', dark: '#4a4258', glow: '#c9bfe0', yield: 24,
    blurb: 'The remains of a world that broke apart. Rich ore tumbles in the wreckage.',
  },
  {
    id: 'whisper', name: 'THE WHISPER', kind: 'anomaly', x: 380, y: 600, radius: 34,
    color: '#b388eb', dark: '#4c2a7a', glow: '#d9b8ff', yield: 30,
    blurb: 'An anomaly that hums on every band at once. It hums back when scanned.',
  },
  {
    id: 'cinder', name: 'CINDER', kind: 'volcanic', x: 210, y: 560, radius: 40,
    color: '#ff6b35', dark: '#7a1f05', glow: '#ffb08a', yield: 16,
    blurb: 'A volcanic world, young and angry. Rivers of fire write new maps daily.',
  },
  {
    id: 'aurelia', name: 'AURELIA', kind: 'ringed', x: 946, y: 636, radius: 36,
    color: '#7ec8c0', dark: '#2a5a54', glow: '#b8efe8', yield: 28,
    blurb: 'A ringed ocean world. Its rings are ice and iron, shining like a road.',
  },
];

/** The three drifting asteroid fields (centre + radius) and the fuel caches. */
export const ROCK_FIELDS = [
  { x: 470, y: 340, radius: 92, rocks: 11 },
  { x: 730, y: 330, radius: 80, rocks: 9 },
  { x: 880, y: 320, radius: 62, rocks: 7 },
];
export const CACHE_SPOTS = [
  { x: 470, y: 470 },
  { x: 700, y: 620 },
];

/** Where the best (fastest) completed survey is kept between visits (this browser only). */
export const BEST_KEY = 'starfall-expedition.best-survey-seconds';

/** Canvas font stack for every HUD and panel label. */
export const FONT = '"Segoe UI", system-ui, sans-serif';

export const PALETTE = {
  space: '#05070f',
  spaceEdge: '#0b1024',
  nebulaViolet: '#3b2a63',
  nebulaTeal: '#123f4a',
  nebulaEmber: '#4a2418',
  star: '#e8ecff',
  starDim: '#8a90b8',
  panel: 'rgba(8, 12, 26, 0.86)',
  panelEdge: '#2a3355',
  text: '#eef1ff',
  muted: '#9aa3c7',
  dim: '#6b7396',
  fuel: '#39d5ff',
  fuelLow: '#ff5d5d',
  mineral: '#ffd166',
  hull: '#7ee787',
  hullLow: '#ff5d5d',
  accent: '#ffd166',
  danger: '#ff5d5d',
  flare: '#ff9a3d',
  scan: '#7ef0c1',
  ship: '#f2f4ff',
  shipDark: '#39415f',
  trail: 'rgba(120, 180, 255, 0.55)',
  logNew: '#7ef0c1',
};
