import { describe, expect, it } from "vitest";
import {
  BRIDGE,
  deckHeight,
  RIVER_HALF_WIDTH,
  riverDistance,
  riverPoints,
  roadCrossings,
} from "../src/sim/forest.ts";
import { segmentDistance } from "../src/sim/math.ts";
import { newGame } from "../src/sim/mission.ts";
import { BED_DEPTH, bedDepth, groundHeight } from "../src/sim/relief.ts";
import type { Vec } from "../src/sim/types.ts";

/** Points every metre along a route, including the leg back to the start. */
const along = (route: readonly Vec[]): readonly Vec[] =>
  route.flatMap((a, i) => {
    const b = route[(i + 1) % route.length] as Vec;
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
    return Array.from({ length: steps }, (_, k) => ({
      x: a.x + ((b.x - a.x) * k) / steps,
      z: a.z + ((b.z - a.z) * k) / steps,
    }));
  });

describe("the river", () => {
  it("is crossed by trucks only on a bridge", () => {
    const trucks = newGame().units.filter((u) => u.kind === "truck");
    expect(trucks.length).toBeGreaterThan(0);
    for (const truck of trucks) {
      for (const p of along(truck.route)) {
        const wet = riverDistance(p) < RIVER_HALF_WIDTH + 2;
        if (wet) expect(deckHeight(p), `truck in the water at ${p.x},${p.z}`).toBeGreaterThan(0);
      }
    }
  });

  it("has nothing standing or waiting in the water", () => {
    const game = newGame();
    for (const thing of [...game.units, ...game.pickups]) {
      expect(riverDistance(thing.pos)).toBeGreaterThan(RIVER_HALF_WIDTH + 3);
    }
  });

  it("raises a deck over every crossing and nowhere else", () => {
    const crossings = roadCrossings();
    expect(crossings.length).toBeGreaterThan(0);
    for (const { pos } of crossings) expect(deckHeight(pos)).toBe(BRIDGE.deck);
    expect(deckHeight({ x: 0, z: 0 })).toBe(0);
    expect(deckHeight({ x: -150, z: -150 })).toBe(0);
  });

  it("has a bed below the water, shelving to nothing at the banks", () => {
    for (const p of riverPoints()) expect(bedDepth(p)).toBeCloseTo(BED_DEPTH, 5);
    expect(bedDepth({ x: 0, z: 0 })).toBe(0);
    const river = riverPoints();
    const bank = { x: -320, z: 120 + RIVER_HALF_WIDTH + 5 };
    expect(segmentDistance(bank, river[1] as Vec, river[2] as Vec)).toBeGreaterThan(
      RIVER_HALF_WIDTH + 4,
    );
    expect(bedDepth(bank)).toBe(0);
  });

  it("keeps a flat valley floor beside it in the mountains, so no land shows through", () => {
    let worst = 0;
    for (let x = -1500; x <= 1500; x += 12) {
      for (let z = -500; z <= 500; z += 12) {
        const edge = Math.max(Math.abs(x), Math.abs(z));
        if (edge < 420 || riverDistance({ x, z }) > 60) continue;
        worst = Math.max(worst, groundHeight({ x, z }));
      }
    }
    expect(worst).toBeLessThan(0.3);
  });
});
