// Senja Grand Prix — every tuning number, colour, track and car in one place.
// The world is a big 2D map (roughly 2600 x 1900 px); the camera follows the
// player car, so the track reads at full size on the minimap and in motion.
// All speeds are px/s; the HUD shows km/h as speed * KMH.
export const VIEW = { width: 1280, height: 720 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** km/h shown for 1 px/s of speed. */
export const KMH = 0.36;

/** Half the asphalt width; cars wider than this off the centreline are off-track. */
export const TRACK_HALF = 58;

/** Laps in a race. */
export const LAPS = 3;

/** How many rivals share the grid with the player. */
export const AI_COUNT = 6;

export const PALETTE = {
  backdrop: '#0d1420',
  grass: '#2e6b34',
  grassDark: '#27592d',
  grassLight: '#35803c',
  sand: '#a8905f',
  asphalt: '#3a3f47',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d8443c',
  kerbWhite: '#f2f2f2',
  line: '#f5d76e',
  water: '#1f6f8b',
  panel: '#101826',
  panelEdge: '#2c3a52',
  text: '#f2f5f9',
  muted: '#9aa7b8',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#58c472',
  smoke: 'rgba(220, 220, 220, 0.55)',
  spark: '#ffd76a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/**
 * The two circuits. `points` are the centreline's control points (closed loop,
 * Catmull-Rom smoothed by track.js). Each track plays differently: Senja Coast
 * is fast and flowing with one hairpin; Kota Tua is tight and technical.
 */
export const TRACKS = [
  {
    id: 'senja',
    name: 'SENJA COAST',
    tag: 'Fast & flowing — one hairpin, long seaside straight',
    points: [
      [480, 420], [900, 280], [1380, 300], [1820, 430], [2120, 720],
      [2060, 1120], [1720, 1300], [1780, 1560], [1400, 1660], [1020, 1520],
      [700, 1620], [430, 1360], [340, 900], [400, 620],
    ],
    lapRecord: '1:24.300',
  },
  {
    id: 'kota',
    name: 'KOTA TUA RING',
    tag: 'Tight & technical — short straights, late braking pays',
    points: [
      [620, 520], [1120, 360], [1620, 470], [1920, 820], [1760, 1220],
      [1320, 1160], [1220, 1460], [820, 1520], [560, 1220], [720, 860],
    ],
    lapRecord: '0:58.700',
  },
];

/**
 * The three cars the player can pick. Each has its own silhouette (drawn by
 * render.js from `shape`), top speed, acceleration and grip — so each one
 * drives differently through the same corners.
 */
export const CARS = [
  {
    id: 'komet',
    name: 'KOMET RX',
    shape: 'dart',
    color: '#ff5a3c',
    dark: '#a92e1c',
    topSpeed: 560,
    accel: 400,
    grip: 5.2,
    steer: 2.75,
    blurb: 'Top speed king — loose tail',
  },
  {
    id: 'banteng',
    name: 'BANTENG GT',
    shape: 'wide',
    color: '#2f9e44',
    dark: '#1c5c29',
    topSpeed: 505,
    accel: 520,
    grip: 7.0,
    steer: 2.45,
    blurb: 'Grips and goes — fast out of corners',
  },
  {
    id: 'garuda',
    name: 'GARUDA S',
    shape: 'long',
    color: '#2f7fe0',
    dark: '#1c4c8a',
    topSpeed: 530,
    accel: 460,
    grip: 6.1,
    steer: 2.6,
    blurb: 'Balanced all-rounder',
  },
];

/** The six rivals: name, colour, silhouette and a skill spread so the field stays close. */
export const RIVALS = [
  { name: 'SARI', color: '#f2c94c', dark: '#8a6d1c', shape: 'dart', skill: 0.99, aggression: 0.9 },
  { name: 'BIMO', color: '#9b59d0', dark: '#5a2f7d', shape: 'wide', skill: 0.96, aggression: 0.7 },
  { name: 'RATNA', color: '#e5539b', dark: '#8a2f5c', shape: 'long', skill: 0.93, aggression: 0.8 },
  { name: 'AGUS', color: '#4fc3f7', dark: '#226a8a', shape: 'dart', skill: 0.90, aggression: 0.6 },
  { name: 'DEWI', color: '#ff9f43', dark: '#8a5516', shape: 'wide', skill: 0.87, aggression: 0.75 },
  { name: 'JOKO', color: '#8bc34a', dark: '#4a6b22', shape: 'long', skill: 0.84, aggression: 0.5 },
];

/** Player physics tuning. */
export const CAR = {
  length: 38,
  width: 20,
  radius: 17,
  /** Steering at full lock, rad/s, before the speed falloff. */
  steerRate: 2.6,
  /** How quickly velocity aligns with the heading (grip). */
  gripBase: 6.0,
  /** Grip while the wheel is hard over at speed — the drift window. */
  gripDrift: 3.8,
  /** Grip off the asphalt. */
  gripOff: 3.0,
  /** Off-track top-speed factor. */
  offTrackSpeed: 0.45,
  /** Seconds of continuous drift that earn a boost. */
  driftBoostTime: 0.8,
  /** Extra px/s while a drift boost lasts, and for how long. */
  boostSpeed: 70,
  boostTime: 1.1,
  brake: 620,
  reverseTop: 140,
  drag: 0.12,
};

/** Countdown lights: seconds per light, then GO. */
export const COUNTDOWN = { light: 0.75, lights: 3 };
