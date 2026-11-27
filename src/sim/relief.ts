import { noise, RIVER_HALF_WIDTH, riverDistance } from "./forest.ts";
import { clamp } from "./math.ts";
import { newGame, SITES } from "./mission.ts";
import { WORLD_HALF } from "./rules.ts";
import type { Vec } from "./types.ts";

/**
 * The shape of the land. Flight rules measure height above the ground, so relief changes
 * only where things are drawn.
 */
const HILL_HEIGHT = 24;
const MOUNTAIN_START = WORLD_HALF + 70;
const MOUNTAIN_FULL = 950;

const smooth = (from: number, to: number, value: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Layered noise in [0, 1). */
export const layered = (x: number, z: number, layers: number): number => {
  let total = 0;
  let weight = 0;
  for (let i = 0; i < layers; i++) {
    const k = 2 ** i;
    total += noise(x * k + i * 17, z * k - i * 31) / k;
    weight += 1 / k;
  }
  return total / weight;
};

let spots: readonly Vec[] | null = null;
/** Places that need level ground: everything that stands, drives or waits there. */
const levelSpots = (): readonly Vec[] => {
  if (spots) return spots;
  const game = newGame();
  spots = [...game.units, ...game.pickups].flatMap((e) =>
    "route" in e && e.route.length > 0 ? e.route : [e.pos],
  );
  return spots;
};

/** 0 where the ground must be flat, rising to 1 in open country. */
const openness = (p: Vec): number => {
  let open = smooth(RIVER_HALF_WIDTH + 7, RIVER_HALF_WIDTH + 55, riverDistance(p));
  for (const site of SITES) {
    const d = Math.hypot(p.x - site.pos.x, p.z - site.pos.z);
    open *= smooth(site.radius + 6, site.radius + 42, d);
  }
  for (const spot of levelSpots()) {
    open *= smooth(6, 26, Math.hypot(p.x - spot.x, p.z - spot.z));
  }
  return open;
};

export const groundHeight = (p: Vec): number => {
  const edge = Math.max(Math.abs(p.x), Math.abs(p.z));
  const hills = Math.max(0, layered(p.x / 85, p.z / 85, 3) - 0.32) * HILL_HEIGHT;
  const rise = smooth(MOUNTAIN_START, MOUNTAIN_FULL, edge);
  if (rise === 0) return hills === 0 ? 0 : hills * openness(p);
  // Ridges where the noise crosses its middle value.
  const ridge = 1 - Math.abs(layered(p.x / 330, p.z / 330, 3) * 2 - 1);
  const mountains = rise * (25 + ridge ** 2.4 * 185);
  // The river keeps a valley through the mountains.
  const valley = smooth(RIVER_HALF_WIDTH + 12, 260, riverDistance(p));
  return hills * openness(p) + mountains * valley;
};
