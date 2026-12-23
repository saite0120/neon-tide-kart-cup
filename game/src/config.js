// Neon Tide Kart Cup — shared tuning, palette and the racer roster.
// One clear job: every number the rest of the game agrees on lives here.

export const RACE = {
  laps: 5,
  racers: 8,
  countdownSeconds: 3.2,
  trackWidth: 196,
  kartLength: 56,
  kartWidth: 34,
};

export const DRIVE = {
  topSpeed: 365,          // world units per second on asphalt
  boostSpeed: 500,
  cometSpeed: 545,
  reverseSpeed: -130,
  acceleration: 300,
  brakePower: 560,
  drag: 0.55,             // fraction of speed shed per second when coasting
  steerRate: 2.25,        // radians per second at full lock, scaled by speed
  driftSteerBonus: 1.35,
  grip: 7.5,              // how fast travel direction chases the nose
  driftGrip: 2.1,
  grassTopSpeed: 175,
  dirtTopSpeed: 285,
  driftChargeSeconds: [0.75, 1.55], // blue sparks, then gold sparks
  driftBoostSeconds: [0.85, 1.5],
  spinSeconds: 1.15,
};

export const PALETTE = {
  deepWater: '#07304a',
  water: '#0b5e7d',
  shallow: '#1593a8',
  foam: '#c9f2ec',
  sand: '#f2d492',
  grass: '#3fae5a',
  grassDark: '#2e8b47',
  grassLight: '#63c873',
  asphalt: '#3c4356',
  asphaltEdge: '#f4f1e6',
  kerbRed: '#e63b4e',
  kerbWhite: '#fff7ea',
  ink: '#17203a',
  paper: '#fff8ec',
  gold: '#ffc53d',
  coral: '#ff6b57',
  teal: '#12c2b2',
  violet: '#7c5cff',
};

export const RACERS = [
  { name: 'YOU',   driver: 'Pip',    body: '#ff6b57', trim: '#ffd23d', helmet: '#fff3d6', skill: 1.0,  aggression: 0.5 },
  { name: 'MARA',  driver: 'Mara',   body: '#12c2b2', trim: '#07304a', helmet: '#0b5e7d', skill: 0.985, aggression: 0.7 },
  { name: 'JUNO',  driver: 'Juno',   body: '#7c5cff', trim: '#ffc53d', helmet: '#2a1a5e', skill: 0.975, aggression: 0.55 },
  { name: 'SOL',   driver: 'Sol',    body: '#ffc53d', trim: '#e63b4e', helmet: '#7a2d12', skill: 0.965, aggression: 0.8 },
  { name: 'WREN',  driver: 'Wren',   body: '#3fae5a', trim: '#fff8ec', helmet: '#14532d', skill: 0.955, aggression: 0.45 },
  { name: 'OTTO',  driver: 'Otto',   body: '#3d8bff', trim: '#ffffff', helmet: '#123a6e', skill: 0.945, aggression: 0.65 },
  { name: 'PEARL', driver: 'Pearl',  body: '#ff8fc7', trim: '#7c5cff', helmet: '#fff0f7', skill: 0.935, aggression: 0.4 },
  { name: 'BRAM',  driver: 'Bram',   body: '#f97316', trim: '#17203a', helmet: '#431407', skill: 0.925, aggression: 0.85 },
];

export const ITEMS = {
  boost:  { label: 'Starfruit Boost', short: 'BOOST',  color: '#ffc53d', icon: 'star' },
  shield: { label: 'Bubble Shield',   short: 'SHIELD', color: '#57d7ff', icon: 'bubble' },
  slick:  { label: 'Ink Slick',       short: 'INK',    color: '#7c5cff', icon: 'drop' },
  comet:  { label: 'Comet Surge',     short: 'COMET',  color: '#ff6b57', icon: 'comet' },
};

// Comeback-weighted item table: leaders defend, trailers surge.
export function rollItem(position, racers, random) {
  const backness = racers <= 1 ? 0 : (position - 1) / (racers - 1); // 0 leading, 1 last
  const table = [
    ['slick', 0.34 - 0.24 * backness],
    ['shield', 0.30 - 0.16 * backness],
    ['boost', 0.30 + 0.18 * backness],
    ['comet', 0.06 + 0.42 * backness * backness],
  ];
  let total = 0;
  for (const [, weight] of table) total += weight;
  let pick = random() * total;
  for (const [item, weight] of table) {
    pick -= weight;
    if (pick <= 0) return item;
  }
  return 'boost';
}

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleWrap(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}
export function ordinal(place) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][place - 1] || `${place}th`;
}
