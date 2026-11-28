import { distance, vec } from "./math.ts";
import { ALTITUDE, BASE_PAD, CAPTIVES_REQUIRED, HELI, UNITS, WEAPONS } from "./rules.ts";
import type { Heli, Pickup, PickupKind, State, Unit, UnitKind, Vec } from "./types.ts";

/** Mission 1, "Broken Canopy". Positions are fictional. */
export const BASE: Vec = vec(-150, -150);

export type Site = { readonly name: string; readonly pos: Vec; readonly radius: number };

export const SITES: readonly Site[] = [
  { name: "Forward base", pos: BASE, radius: 39 },
  { name: "East radar", pos: vec(-110, 20), radius: 18 },
  { name: "West radar", pos: vec(60, -110), radius: 18 },
  { name: "Prison camp", pos: vec(40, 50), radius: 22 },
  { name: "Command post", pos: vec(140, 135), radius: 26 },
];

type Placement = readonly [UnitKind, number, number];

const PLACEMENTS: readonly Placement[] = [
  // Picket on the way out.
  ["rifleman", -112, -108],
  ["rifleman", -104, -114],
  // East radar.
  ["radar", -110, 20],
  ["flak", -98, 10],
  ["rifleman", -118, 8],
  ["rifleman", -102, 32],
  ["hut", -122, 28],
  // West radar.
  ["radar", 60, -110],
  ["flak", 48, -100],
  ["rifleman", 72, -100],
  ["rifleman", 66, -124],
  ["hut", 46, -120],
  // Prison camp.
  ["cage", 40, 50],
  ["flak", 56, 62],
  ["rifleman", 30, 42],
  ["rifleman", 50, 40],
  ["rifleman", 32, 62],
  ["hut", 24, 54],
  ["hut", 54, 48],
  // Command post.
  ["command", 140, 135],
  ["sam", 120, 118],
  ["sam", 158, 112],
  ["flak", 124, 150],
  ["flak", 150, 154],
  ["rifleman", 132, 122],
  ["rifleman", 146, 120],
  ["hut", 156, 138],
  // Lone missile site covering the river.
  ["sam", -20, -10],
];

/**
 * Trucks keep to dry ground. The first runs the track to the bridge and back, crossing the
 * river only on the bridge; the second circles the clearing below the command post.
 */
const TRUCK_ROUTES: readonly (readonly Vec[])[] = [
  [vec(-65, -86), vec(10, -92), vec(24, -30), vec(34, 14), vec(24, -30), vec(10, -92)],
  [vec(80, 80), vec(110, 60), vec(120, 90), vec(90, 105)],
];

const SUPPLIES: readonly (readonly [PickupKind, number, number])[] = [
  ["fuel", -132, -60],
  ["fuel", -60, 40],
  ["fuel", 20, -90],
  ["fuel", 10, 20],
  ["fuel", 100, 40],
  ["fuel", 100, 150],
  ["ammo", -90, 55],
  ["ammo", 85, -75],
  ["ammo", 80, 110],
  ["armour", -40, -120],
  ["armour", 5, 95],
];

export const freshHeli = (): Heli => ({
  pos: BASE,
  vel: vec(0, 0),
  altitude: ALTITUDE.start,
  selected: ALTITUDE.start,
  heading: Math.PI / 4,
  armour: HELI.armour,
  fuel: HELI.fuel,
  ammo: {
    cannon: WEAPONS.cannon.ammo,
    rocket: WEAPONS.rocket.ammo,
    missile: WEAPONS.missile.ammo,
  },
  cooldown: { cannon: 0, rocket: 0, missile: 0 },
  passengers: 0,
  winch: null,
});

export const makeUnit = (
  id: number,
  kind: UnitKind,
  pos: Vec,
  route: readonly Vec[] = [],
): Unit => ({ id, kind, pos, hp: UNITS[kind].hp, cooldown: 1, aim: 0, route, leg: 0 });

export const newGame = (seed = 1): State => {
  const fixed = PLACEMENTS.map(([kind, x, z], i) => makeUnit(i + 1, kind, vec(x, z)));
  const trucks = TRUCK_ROUTES.map((route, i) =>
    makeUnit(fixed.length + i + 1, "truck", route[0] ?? BASE, route),
  );
  const units = [...fixed, ...trucks];
  const pickups: Pickup[] = SUPPLIES.map(([kind, x, z], i) => ({
    id: units.length + i + 1,
    kind,
    pos: vec(x, z),
  }));
  return {
    time: 0,
    status: "playing",
    heli: freshHeli(),
    units,
    shots: [],
    pickups,
    lives: HELI.lives,
    delivered: 0,
    score: 0,
    crashTimer: 0,
    nextId: units.length + pickups.length + 1,
    seed,
    events: [],
  };
};

export type ObjectiveId = "radar" | "rescue" | "command" | "return";

export type Objective = {
  readonly id: ObjectiveId;
  readonly text: string;
  readonly done: boolean;
};

const alive = (state: State, kind: UnitKind): number =>
  state.units.filter((u) => u.kind === kind).length;

export const atBase = (state: State): boolean => distance(state.heli.pos, BASE) <= BASE_PAD.radius;

export const objectives = (state: State): readonly Objective[] => {
  const radars = alive(state, "radar");
  const main: readonly Objective[] = [
    { id: "radar", text: `Destroy the radar stations (${2 - radars}/2)`, done: radars === 0 },
    {
      id: "rescue",
      text: `Free the captives and fly them home (${state.delivered}/${CAPTIVES_REQUIRED})`,
      done: state.delivered >= CAPTIVES_REQUIRED,
    },
    { id: "command", text: "Destroy the command post", done: alive(state, "command") === 0 },
  ];
  return [...main, { id: "return", text: "Return to base", done: state.status === "won" }];
};

export const currentObjective = (state: State): Objective | undefined =>
  objectives(state).find((o) => !o.done);
