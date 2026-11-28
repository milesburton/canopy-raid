import { obstacles, PERIMETER, toWorld } from "./base.ts";
import { bearing, random, segmentDistance, vec } from "./math.ts";
import { newGame, SITES } from "./mission.ts";
import { ALTITUDE } from "./rules.ts";
import type { Vec } from "./types.ts";

/** The river and the trees: the view draws them and flight has to clear them. */
const RIVER: readonly Vec[] = [
  // The ends run on into the mountains.
  vec(-1500, 260),
  vec(-700, 150),
  vec(-320, 120),
  vec(-180, 90),
  vec(-70, 85),
  vec(-30, 40),
  vec(-45, -45),
  vec(10, -60),
  vec(95, -20),
  vec(190, -45),
  vec(320, -30),
  vec(700, -110),
  vec(1500, -60),
];
export const RIVER_HALF_WIDTH = 9;

export const riverDistance = (p: Vec): number =>
  Math.min(...RIVER.slice(1).map((end, i) => segmentDistance(p, RIVER[i] as Vec, end)));

export const riverPoints = (): readonly Vec[] => RIVER;

const hash = (x: number, z: number): number =>
  random(Math.imul(x, 73856093) ^ Math.imul(z, 19349663))[0];

/** Smooth value noise, so the ground colour varies in patches. */
export const noise = (x: number, z: number): number => {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const fx = smooth(x - xi);
  const fz = smooth(z - zi);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(hash(xi, zi), hash(xi + 1, zi), fx),
    mix(hash(xi, zi + 1), hash(xi + 1, zi + 1), fx),
    fz,
  );
};

/** Dirt tracks from the base gate to each site. */
export const ROADS: readonly (readonly Vec[])[] = [
  [toWorld(0, PERIMETER + 2), vec(-118, -100), vec(-112, -35), vec(-110, 4)],
  [vec(-118, -100), vec(-65, -86), vec(10, -92), vec(46, -106)],
  [vec(10, -92), vec(24, -30), vec(34, 14), vec(40, 32)],
  [vec(52, 62), vec(96, 76), vec(124, 114)],
];

const cross = (a: Vec, b: Vec, c: Vec, d: Vec): Vec | null => {
  const r = vec(b.x - a.x, b.z - a.z);
  const s = vec(d.x - c.x, d.z - c.z);
  const denominator = r.x * s.z - r.z * s.x;
  if (denominator === 0) return null;
  const t = ((c.x - a.x) * s.z - (c.z - a.z) * s.x) / denominator;
  const u = ((c.x - a.x) * r.z - (c.z - a.z) * r.x) / denominator;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? vec(a.x + r.x * t, a.z + r.z * t) : null;
};

/** Where a track meets the river, and so needs a bridge. */
export const roadCrossings = (): readonly { pos: Vec; heading: number }[] =>
  ROADS.flatMap((road) =>
    road.slice(1).flatMap((end, i) => {
      const start = road[i] as Vec;
      return RIVER.slice(1).flatMap((to, j) => {
        const pos = cross(start, end, RIVER[j] as Vec, to);
        return pos ? [{ pos, heading: bearing(start, end) }] : [];
      });
    }),
  );

/** Bridges span the river and its sloping banks, even where it bends beside a crossing. */
export const BRIDGE = { length: RIVER_HALF_WIDTH * 2 + 14, halfWidth: 2.4, deck: 1.05 } as const;

/** Height of a bridge deck above the ground here, or 0 off the bridges. */
export const deckHeight = (p: Vec): number =>
  roadCrossings().some(({ pos, heading }) => {
    const along = (p.x - pos.x) * Math.sin(heading) + (p.z - pos.z) * Math.cos(heading);
    const across = (p.x - pos.x) * Math.cos(heading) - (p.z - pos.z) * Math.sin(heading);
    return Math.abs(along) <= BRIDGE.length / 2 && Math.abs(across) <= BRIDGE.halfWidth;
  })
    ? BRIDGE.deck
    : 0;

/** Places where trees would hide something the player needs to see. */
const clearOfPlay = (): ((p: Vec) => boolean) => {
  const game = newGame();
  const spots = [...game.units, ...game.pickups].map((e) => e.pos);
  const tracks = ROADS.flatMap((road) => road.slice(1).map((b, i) => [road[i] as Vec, b] as const));
  const routes = game.units.flatMap((u) =>
    u.route.map((a, i) => [a, u.route[(i + 1) % u.route.length] as Vec] as const),
  );
  return (p) =>
    riverDistance(p) > RIVER_HALF_WIDTH + 3 &&
    SITES.every((s) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > s.radius) &&
    spots.every((s) => Math.hypot(p.x - s.x, p.z - s.z) > 9) &&
    routes.every(([a, b]) => segmentDistance(p, a, b) > 7) &&
    tracks.every(([a, b]) => segmentDistance(p, a, b) > 4.5);
};

export type Tree = {
  readonly pos: Vec;
  readonly size: number;
  readonly shade: number;
  readonly palm: boolean;
};

const plant = (): readonly Tree[] => {
  const clear = clearOfPlay();
  const places: Tree[] = [];
  const spacing = 6.2;
  for (let i = -48; i <= 48; i++) {
    for (let j = -48; j <= 48; j++) {
      const pos = vec(
        i * spacing + (hash(i, j) - 0.5) * 5,
        j * spacing + (hash(j, i + 99) - 0.5) * 5,
      );
      const density = noise(pos.x / 35 + 40, pos.z / 35);
      if (hash(i + 7, j - 3) > density + 0.35 || !clear(pos)) continue;
      places.push({
        pos,
        size: 0.7 + hash(i - 11, j + 5) * 0.8,
        shade: hash(i + 31, j + 17),
        palm: hash(i - 5, j - 29) > 0.82,
      });
    }
  }
  return places;
};

/** Crown radius and top of a tree of size 1, matching the models in the view. */
const CROWN = 2.6;
const TOP = { broad: 6.4, palm: 4.9 } as const;
const CELL = 8;

let planted: readonly Tree[] | null = null;
const grid = new Map<string, Tree[]>();

export const forest = (): readonly Tree[] => {
  if (planted) return planted;
  planted = plant();
  for (const tree of planted) {
    const key = `${Math.floor(tree.pos.x / CELL)},${Math.floor(tree.pos.z / CELL)}`;
    grid.set(key, [...(grid.get(key) ?? []), tree]);
  }
  return planted;
};

/** The lowest an aircraft can be at a spot without striking trees or buildings. */
export const floorAt = (p: Vec): number => {
  forest();
  let floor: number = ALTITUDE.min;
  const cx = Math.floor(p.x / CELL);
  const cz = Math.floor(p.z / CELL);
  for (let x = cx - 1; x <= cx + 1; x++) {
    for (let z = cz - 1; z <= cz + 1; z++) {
      for (const tree of grid.get(`${x},${z}`) ?? []) {
        if (Math.hypot(p.x - tree.pos.x, p.z - tree.pos.z) > CROWN * tree.size) continue;
        const top = (tree.palm ? TOP.palm : TOP.broad) * tree.size;
        floor = Math.max(floor, top + ALTITUDE.clearance);
      }
    }
  }
  for (const o of obstacles) {
    if (Math.hypot(p.x - o.pos.x, p.z - o.pos.z) > o.radius) continue;
    floor = Math.max(floor, o.height + ALTITUDE.clearance);
  }
  return floor;
};
