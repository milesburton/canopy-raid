import { add, bearing, distance, forward, rightOf, scale, sub, vec } from "./math.ts";
import { BASE } from "./mission.ts";
import { groundHeight } from "./relief.ts";
import type { Vec } from "./types.ts";

/**
 * Other aircraft in the sky. They are scenery: they follow fixed routes, take no part in the
 * fight and depend only on the time, so the same flight always sees the same traffic.
 */
export type FlyerKind = "transport" | "jet" | "uav" | "quad";

export type Flyer = {
  readonly id: string;
  readonly kind: FlyerKind;
  readonly pos: Vec;
  /** Height above river level, raised where needed to clear the mountains. */
  readonly height: number;
  readonly heading: number;
  /** Positive banks into a turn to the right, in radians. */
  readonly bank: number;
};

/** Where each member of a formation sits: distance to the right and behind the leader. */
type Slot = readonly [number, number];

type Pass = {
  readonly id: string;
  readonly kind: FlyerKind;
  readonly from: Vec;
  readonly to: Vec;
  readonly height: number;
  readonly speed: number;
  /** Seconds between one pass and the next. */
  readonly every: number;
  /** Seconds into the flight when the first pass is at `from`. */
  readonly first: number;
  readonly slots: readonly Slot[];
};

type Orbit = {
  readonly id: string;
  readonly kind: FlyerKind;
  readonly centre: Vec;
  readonly radius: number;
  readonly height: number;
  readonly speed: number;
  readonly start: number;
};

const ahead = (along: number, across: number): Vec =>
  // The player takes off from the base facing north-east of the map's diagonal.
  add(BASE, add(scale(forward(Math.PI / 4), along), scale(rightOf(Math.PI / 4), across)));

export const PASSES: readonly Pass[] = [
  {
    id: "jets",
    kind: "jet",
    from: ahead(130, -420),
    to: ahead(150, 560),
    height: 62,
    speed: 130,
    every: 47,
    first: 0.5,
    slots: [
      [0, 0],
      [14, 16],
    ],
  },
  {
    id: "transport",
    kind: "transport",
    from: ahead(-260, -60),
    to: ahead(900, 120),
    height: 88,
    speed: 42,
    every: 95,
    first: 1,
    slots: [[0, 0]],
  },
  {
    id: "drones",
    kind: "quad",
    from: ahead(75, 120),
    to: ahead(45, -190),
    height: 36,
    speed: 17,
    every: 41,
    first: 0,
    slots: [
      [0, 0],
      [6, 7],
      [-6, 7],
    ],
  },
  {
    id: "cross-jets",
    kind: "jet",
    from: vec(620, -260),
    to: vec(-640, 330),
    height: 70,
    speed: 145,
    every: 61,
    first: 23,
    slots: [
      [0, 0],
      [-14, 15],
      [14, 15],
    ],
  },
  {
    id: "airlift",
    kind: "transport",
    from: vec(-700, 140),
    to: vec(700, 20),
    height: 115,
    speed: 48,
    every: 80,
    first: 38,
    slots: [
      [0, 0],
      [40, 60],
    ],
  },
  {
    id: "river-drones",
    kind: "quad",
    from: vec(-260, 120),
    to: vec(260, -70),
    height: 34,
    speed: 20,
    every: 52,
    first: 12,
    slots: [
      [0, 0],
      [7, 9],
    ],
  },
];

export const ORBITS: readonly Orbit[] = [
  {
    id: "watch",
    kind: "uav",
    centre: ahead(150, 10),
    radius: 75,
    height: 52,
    speed: 24,
    start: 4,
  },
  {
    id: "overwatch",
    kind: "uav",
    centre: vec(60, 60),
    radius: 150,
    height: 78,
    speed: 28,
    start: 1,
  },
];

const CLEARANCE = 30;
const clearing = (height: number, pos: Vec): number =>
  Math.max(height, groundHeight(pos) + CLEARANCE);

const passing = (pass: Pass, time: number): readonly Flyer[] => {
  const flown = time - pass.first;
  if (flown < 0) return [];
  const gone = (flown % pass.every) * pass.speed;
  const heading = bearing(pass.from, pass.to);
  const reach = distance(pass.from, pass.to);
  const along = scale(sub(pass.to, pass.from), 1 / reach);
  return pass.slots.flatMap(([right, behind], i) => {
    const travelled = gone - behind;
    if (travelled < 0 || travelled > reach) return [];
    const pos = add(add(pass.from, scale(along, travelled)), scale(rightOf(heading), right));
    const height = clearing(pass.height, pos);
    return [{ id: `${pass.id}-${i}`, kind: pass.kind, pos, height, heading, bank: 0 }];
  });
};

const circling = (orbit: Orbit, time: number): Flyer => {
  const angle = orbit.start + (time * orbit.speed) / orbit.radius;
  const pos = add(orbit.centre, scale(forward(angle), orbit.radius));
  return {
    id: orbit.id,
    kind: orbit.kind,
    pos,
    height: clearing(orbit.height, pos),
    // Moving anticlockwise seen from above, which is a turn to the left.
    heading: angle + Math.PI / 2,
    bank: -Math.atan((orbit.speed * orbit.speed) / (orbit.radius * 9.8)),
  };
};

export const trafficAt = (time: number): readonly Flyer[] => [
  ...PASSES.flatMap((pass) => passing(pass, time)),
  ...ORBITS.map((orbit) => circling(orbit, time)),
];
