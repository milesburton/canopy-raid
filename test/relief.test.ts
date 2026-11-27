import { describe, expect, it } from "vitest";
import { forest, RIVER_HALF_WIDTH, ROADS, riverPoints } from "../src/sim/forest.ts";
import { newGame, SITES } from "../src/sim/mission.ts";
import { groundHeight, layered } from "../src/sim/relief.ts";

const grid = (reach: number, spacing: number) => {
  const count = Math.floor((reach * 2) / spacing) + 1;
  return Array.from({ length: count * count }, (_, i) => ({
    x: -reach + (i % count) * spacing,
    z: -reach + Math.floor(i / count) * spacing,
  }));
};

describe("relief", () => {
  it("keeps the river at water level", () => {
    for (const point of riverPoints()) expect(groundHeight(point)).toBe(0);
    expect(groundHeight({ x: -320 + RIVER_HALF_WIDTH, z: 120 })).toBe(0);
  });

  it("is level wherever something stands or lands", () => {
    const game = newGame();
    const places = [...SITES, ...game.units, ...game.pickups].map((e) => e.pos);
    for (const pos of places) expect(groundHeight(pos)).toBeCloseTo(0, 5);
  });

  it("has hills in open country that stay modest where the mission is flown", () => {
    const heights = grid(200, 10).map(groundHeight);
    expect(Math.max(...heights)).toBeGreaterThan(6);
    expect(Math.max(...heights)).toBeLessThan(18);
    expect(Math.min(...heights)).toBe(0);
  });

  it("rises to mountains around the horizon", () => {
    const heights = grid(1400, 100).map(groundHeight);
    expect(Math.max(...heights)).toBeGreaterThan(130);
  });

  it("changes gently enough to fly over", () => {
    for (const pos of grid(200, 7)) {
      const step = Math.abs(groundHeight({ x: pos.x + 1, z: pos.z }) - groundHeight(pos));
      expect(step).toBeLessThan(1.2);
    }
  });

  it("is the same every time, under trees and tracks too", () => {
    for (const pos of [
      ...forest()
        .slice(0, 50)
        .map((t) => t.pos),
      ...ROADS.flat(),
    ]) {
      expect(groundHeight(pos)).toBe(groundHeight({ ...pos }));
    }
    expect(layered(3.2, 4.7, 3)).toBeGreaterThanOrEqual(0);
    expect(layered(3.2, 4.7, 3)).toBeLessThan(1);
  });
});
