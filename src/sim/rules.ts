import type { PickupKind, PlayerWeapon, ShotKind, UnitKind } from "./types.ts";

/** Every tuning number lives here. */
export const WORLD_HALF = 200;

export const HELI = {
  turnRate: 2.6,
  acceleration: 56,
  strafeFactor: 0.7,
  drag: 2,
  radius: 2.2,
  armour: 600,
  fuel: 100,
  idleBurn: 0.35,
  moveBurn: 0.25,
  seats: 6,
  lives: 3,
} as const;

export const WINCH = { reach: 4, maxSpeed: 7, seconds: 1, ceiling: 10 } as const;

export const ALTITUDE = {
  min: 3,
  max: 24,
  start: 10,
  /** Units per second under the pilot's control. */
  rate: 10,
  /** Faster rise when trees force the aircraft up. */
  liftRate: 28,
  /** Room kept above a treetop. */
  clearance: 2.2,
  /** Rifles and truck guns cannot reach above this. */
  gunCeiling: 14,
  /** Missile sites cannot see, or follow, an aircraft below this. */
  samFloor: 9,
} as const;

export const BASE_PAD = { radius: 9, fuelPerSecond: 25, armourPerSecond: 60 } as const;

/** Share of the aircraft's movement that enemy gunners allow for when aiming. */
export const GUNNER_LEAD = 0.7;

export const ARMOUR_PER_RESCUE = 100;
export const ARMOUR_CRATE = 300;
export const CAPTIVES_REQUIRED = 4;
export const CRASH_SECONDS = 2.5;

export type WeaponSpec = {
  readonly ammo: number;
  readonly cooldown: number;
  readonly speed: number;
  readonly ttl: number;
  readonly damage: number;
  /** Half angle within which the weapon locks onto a target, in radians. */
  readonly cone: number;
  /** Blast radius; 0 hits one thing only. */
  readonly splash: number;
  /** Radians per second a missile can steer. */
  readonly homing: number;
};

export const WEAPONS: Readonly<Record<PlayerWeapon, WeaponSpec>> = {
  cannon: {
    ammo: 1100,
    cooldown: 0.09,
    speed: 110,
    ttl: 0.45,
    damage: 8,
    cone: 0.24,
    splash: 0,
    homing: 0,
  },
  rocket: {
    ammo: 38,
    cooldown: 0.35,
    speed: 75,
    ttl: 0.8,
    damage: 55,
    cone: 0.14,
    splash: 5,
    homing: 0,
  },
  missile: {
    ammo: 8,
    cooldown: 0.9,
    speed: 60,
    ttl: 1.8,
    damage: 160,
    cone: 0.8,
    splash: 3,
    homing: 3.5,
  },
};

export type EnemyWeapon = {
  readonly shot: ShotKind;
  readonly range: number;
  /** Range while any radar station still stands. */
  readonly radarRange: number;
  readonly cooldown: number;
  readonly speed: number;
  readonly damage: number;
  readonly spread: number;
  readonly homing: number;
  /** The weapon only engages aircraft between these altitudes. */
  readonly minAltitude: number;
  readonly maxAltitude: number;
};

export type UnitSpec = {
  readonly hp: number;
  readonly radius: number;
  readonly score: number;
  readonly speed: number;
  readonly weapon: EnemyWeapon | null;
};

const gun = (
  shot: ShotKind,
  range: number,
  cooldown: number,
  speed: number,
  damage: number,
  spread: number,
  maxAltitude: number = ALTITUDE.max,
): EnemyWeapon => ({
  shot,
  range,
  radarRange: range,
  cooldown,
  speed,
  damage,
  spread,
  homing: 0,
  minAltitude: 0,
  maxAltitude,
});

export const UNITS: Readonly<Record<UnitKind, UnitSpec>> = {
  rifleman: {
    hp: 16,
    radius: 1.4,
    score: 50,
    speed: 0,
    weapon: gun("bullet", 28, 1.4, 45, 4, 0.09, ALTITUDE.gunCeiling),
  },
  flak: { hp: 90, radius: 2.6, score: 200, speed: 0, weapon: gun("flak", 42, 1, 55, 14, 0.07) },
  sam: {
    hp: 120,
    radius: 3,
    score: 350,
    speed: 0,
    weapon: {
      shot: "sam",
      range: 48,
      radarRange: 75,
      cooldown: 5,
      speed: 34,
      damage: 70,
      spread: 0,
      homing: 1.5,
      minAltitude: ALTITUDE.samFloor,
      maxAltitude: ALTITUDE.max,
    },
  },
  truck: {
    hp: 140,
    radius: 3,
    score: 300,
    speed: 7,
    weapon: gun("bullet", 32, 0.8, 50, 8, 0.08, ALTITUDE.gunCeiling),
  },
  radar: { hp: 220, radius: 4, score: 1000, speed: 0, weapon: null },
  command: { hp: 400, radius: 6, score: 2000, speed: 0, weapon: null },
  cage: { hp: 40, radius: 3.5, score: 0, speed: 0, weapon: null },
  hut: { hp: 60, radius: 3, score: 25, speed: 0, weapon: null },
};

export const PICKUP_LABELS: Readonly<Record<PickupKind, string>> = {
  fuel: "Fuel taken on",
  ammo: "Ammunition restocked",
  armour: "Armour patched",
  captive: "Captive aboard",
};
