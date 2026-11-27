import { random, segmentDistance, vec } from "./math.ts";
import { BASE, newGame, SITES } from "./mission.ts";
import { ALTITUDE } from "./rules.ts";
import type { Vec } from "./types.ts";

/** The river and the trees: the view draws them and flight has to clear them. */
const RIVER: readonly Vec[] = [
  vec(-320, 120),
  vec(-180, 90),
  vec(-70, 85),
  vec(-30, 40),
  vec(-45, -45),
  vec(10, -60),
  vec(95, -20),
  vec(190, -45),
  vec(320, -30),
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

/** Places where trees would hide something the player needs to see. */
const clearOfPlay = (): ((p: Vec) => boolean) => {
  const game = newGame();
  const spots = [...game.units, ...game.pickups].map((e) => e.pos);
  const routes = game.units.flatMap((u) =>
    u.route.map((a, i) => [a, u.route[(i + 1) % u.route.length] as Vec] as const),
  );
  return (p) =>
    riverDistance(p) > RIVER_HALF_WIDTH + 3 &&
    SITES.every((s) => Math.hypot(p.x - s.pos.x, p.z - s.pos.z) > s.radius) &&
    spots.every((s) => Math.hypot(p.x - s.x, p.z - s.z) > 9) &&
    routes.every(([a, b]) => segmentDistance(p, a, b) > 7) &&
    Math.hypot(p.x - BASE.x, p.z - BASE.z) > 24;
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

/** The lowest an aircraft can be at a spot without striking the canopy. */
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
  return floor;
};
