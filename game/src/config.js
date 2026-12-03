// Tuning numbers and the roster: car classes, rival drivers and race rules. Units are metres and seconds.

export const GAME_TITLE = 'LINTAS SENJA';
export const GAME_SUBTITLE = 'Nusantara Grand Prix';

export const SIM_STEP = 1 / 120;
export const MAX_STEPS_PER_FRAME = 12;
export const LAPS = 3;
export const FIELD_SIZE = 6;
export const KMH = 3.6;

// Three car classes that drive differently and look different from the side.
export const CAR_CLASSES = {
  kancil: {
    id: 'kancil',
    name: 'Kancil S1',
    blurb: 'Light hatch. Quick off the line, turns in sharp, slides easily.',
    accel: 16.5,
    topSpeed: 57,
    brake: 30,
    grip: 13,
    driftGrip: 3.0,
    maxLat: 23,
    wheelbase: 2.4,
    mass: 0.85,
    length: 3.9,
    width: 1.8,
    stats: { speed: 3, accel: 5, grip: 4, drift: 5 },
  },
  banteng: {
    id: 'banteng',
    name: 'Banteng GT',
    blurb: 'Heavy grand tourer. Huge top speed, brake early for the hairpins.',
    accel: 13,
    topSpeed: 66,
    brake: 26,
    grip: 10,
    driftGrip: 2.4,
    maxLat: 20,
    wheelbase: 2.9,
    mass: 1.35,
    length: 4.7,
    width: 2.0,
    stats: { speed: 5, accel: 3, grip: 3, drift: 4 },
  },
  elang: {
    id: 'elang',
    name: 'Elang P9',
    blurb: 'Winged prototype. Glued to the road in corners, hard to drift.',
    accel: 14.5,
    topSpeed: 61,
    brake: 33,
    grip: 16,
    driftGrip: 1.9,
    maxLat: 27,
    wheelbase: 2.8,
    mass: 1.0,
    length: 4.5,
    width: 1.9,
    stats: { speed: 4, accel: 4, grip: 5, drift: 2 },
  },
};

export const CLASS_ORDER = ['kancil', 'banteng', 'elang'];

export const PLAYER_LIVERY = { body: 0xf2c230, stripe: 0x1a1a1a, name: 'YOU' };

// The rival field: original drivers with their own liveries and skill.
export const RIVALS = [
  { name: 'Raka', car: 'banteng', body: 0xd8332b, stripe: 0xf4f0e6, skill: 0.985 },
  { name: 'Sekar', car: 'elang', body: 0x2f7de1, stripe: 0xffffff, skill: 0.975 },
  { name: 'Bayu', car: 'kancil', body: 0x2bb673, stripe: 0x10301f, skill: 0.965 },
  { name: 'Wulan', car: 'elang', body: 0xe86fb0, stripe: 0x2a1030, skill: 0.955 },
  { name: 'Dimas', car: 'banteng', body: 0xf07a22, stripe: 0x1d1d1d, skill: 0.945 },
];

export const DRIFT = {
  minSpeed: 14,
  chargeRate: 0.32,
  boostTime: 1.6,
  boostAccel: 9,
  boostTop: 9,
};

export const NITRO = {
  max: 1,
  drain: 0.45,
  accel: 7,
  top: 7,
  passiveFill: 0.025,
};

export const OFFROAD = { drag: 0.9, topScale: 0.62, gripScale: 0.55 };
export const WALL_VERGE = 7;

export const CAMERA = {
  distance: 7.2,
  height: 2.6,
  lookAhead: 6,
  fovBase: 64,
  fovFast: 82,
  follow: 7,
};
