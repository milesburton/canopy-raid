import { describe, expect, it } from "vitest";
import { distance } from "../src/sim/math.ts";
import { BASE } from "../src/sim/mission.ts";
import { groundHeight } from "../src/sim/relief.ts";
import { ALTITUDE } from "../src/sim/rules.ts";
import { PASSES, trafficAt } from "../src/sim/traffic.ts";

const times = Array.from({ length: 600 }, (_, i) => i * 0.5);
const kinds = (from: number, to: number) =>
  new Set(
    times
      .filter((t) => t >= from && t <= to)
      .flatMap((t) => trafficAt(t))
      .filter((f) => distance(f.pos, BASE) < 320)
      .map((f) => f.kind),
  );

describe("air traffic", () => {
  it("depends only on the time", () => {
    expect(trafficAt(17.3)).toEqual(trafficAt(17.3));
  });

  it("brings drones and aircraft past the base soon after take-off", () => {
    expect(kinds(0, 12)).toEqual(new Set(["jet", "transport", "quad", "uav"]));
  });

  it("keeps flying for as long as the mission lasts", () => {
    for (const from of [0, 60, 120, 180, 240]) {
      const seen = new Set(
        times
          .filter((t) => t >= from && t < from + 60)
          .flatMap((t) => trafficAt(t).map((f) => f.kind)),
      );
      expect(seen).toEqual(new Set(["jet", "transport", "quad", "uav"]));
    }
  });

  it("never reaches down to the height the player can fly at", () => {
    for (const flyer of times.flatMap(trafficAt)) {
      expect(flyer.height - groundHeight(flyer.pos)).toBeGreaterThan(30 - 1e-9);
      expect(flyer.height).toBeGreaterThan(ALTITUDE.max);
    }
  });

  it("gives every aircraft its own name", () => {
    for (const t of times) {
      const ids = trafficAt(t).map((f) => f.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("moves each aircraft smoothly along its nose", () => {
    for (const t of [4, 9, 30, 55]) {
      const later = new Map(trafficAt(t + 0.1).map((f) => [f.id, f]));
      for (const flyer of trafficAt(t)) {
        const next = later.get(flyer.id);
        if (!next) continue;
        const dx = next.pos.x - flyer.pos.x;
        const dz = next.pos.z - flyer.pos.z;
        // A pass that has just started again has jumped back to its beginning.
        if (Math.hypot(dx, dz) > 30) continue;
        expect(dx * Math.sin(flyer.heading) + dz * Math.cos(flyer.heading)).toBeGreaterThan(0);
      }
    }
  });

  it("repeats each route after its interval", () => {
    const pass = PASSES.find((p) => p.id === "drones");
    if (!pass) throw new Error("missing route");
    const at = (t: number) => trafficAt(t).find((f) => f.id === "drones-0")?.pos;
    expect(at(pass.first + 3)).toEqual(at(pass.first + 3 + pass.every));
    expect(trafficAt(0).some((f) => f.id.startsWith("cross-jets"))).toBe(false);
  });
});
