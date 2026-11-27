import type { Vec } from "./types.ts";

export const vec = (x: number, z: number): Vec => ({ x, z });
export const add = (a: Vec, b: Vec): Vec => vec(a.x + b.x, a.z + b.z);
export const sub = (a: Vec, b: Vec): Vec => vec(a.x - b.x, a.z - b.z);
export const scale = (a: Vec, k: number): Vec => vec(a.x * k, a.z * k);
export const dot = (a: Vec, b: Vec): number => a.x * b.x + a.z * b.z;
export const length = (a: Vec): number => Math.hypot(a.x, a.z);
export const distance = (a: Vec, b: Vec): number => length(sub(a, b));

export const forward = (heading: number): Vec => vec(Math.sin(heading), Math.cos(heading));
export const rightOf = (heading: number): Vec => vec(-Math.cos(heading), Math.sin(heading));
export const bearing = (from: Vec, to: Vec): number => Math.atan2(to.x - from.x, to.z - from.z);

/** Smallest signed turn from one heading to another, in (-PI, PI]. */
export const angleDiff = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) return d - Math.PI * 2;
  if (d <= -Math.PI) return d + Math.PI * 2;
  return d;
};

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Distance from a point to the segment a-b, so fast shots cannot skip past a target. */
export const segmentDistance = (point: Vec, a: Vec, b: Vec): number => {
  const ab = sub(b, a);
  const lengthSquared = ab.x * ab.x + ab.z * ab.z;
  if (lengthSquared === 0) return distance(point, a);
  const ap = sub(point, a);
  const t = clamp((ap.x * ab.x + ap.z * ab.z) / lengthSquared, 0, 1);
  return distance(point, add(a, scale(ab, t)));
};

/** Seeded generator (mulberry32): returns a value in [0, 1) and the next seed. */
export const random = (seed: number): readonly [number, number] => {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), next | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
};
