import { describe, expect, it } from "vitest";
import { autopilot, chooseGoal } from "../src/sim/autopilot.ts";
import { angleDiff, random, segmentDistance } from "../src/sim/math.ts";
import { BASE, currentObjective, newGame, objectives } from "../src/sim/mission.ts";
import { CAPTIVES_REQUIRED, WORLD_HALF } from "../src/sim/rules.ts";
import { step } from "../src/sim/step.ts";
import type { State } from "../src/sim/types.ts";
import { DT, idle, sandbox } from "./helpers.ts";

const fullMission = (seed: number): State => {
  let state = newGame(seed);
  for (let t = 0; t < 900 && state.status !== "won" && state.status !== "lost"; t += DT) {
    state = step(state, autopilot(state), DT);
  }
  return state;
};

describe("mission", () => {
  it("lays out unique ids inside the map", () => {
    const game = newGame();
    const ids = [...game.units, ...game.pickups].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of [...game.units, ...game.pickups]) {
      expect(Math.abs(e.pos.x)).toBeLessThan(WORLD_HALF);
      expect(Math.abs(e.pos.z)).toBeLessThan(WORLD_HALF);
    }
  });

  it("starts with the radar stations as the first objective", () => {
    expect(currentObjective(newGame())?.id).toBe("radar");
    expect(objectives(newGame()).every((o) => !o.done)).toBe(true);
  });

  it("is won only after every objective, back at base", () => {
    const cleared = { ...sandbox([], { pos: BASE }), delivered: CAPTIVES_REQUIRED };
    expect(step(cleared, idle, DT).status).toBe("won");
    const short = { ...cleared, delivered: CAPTIVES_REQUIRED - 1 };
    expect(step(short, idle, DT).status).toBe("playing");
    const away = { ...cleared, heli: { ...cleared.heli, pos: { x: 0, z: 0 } } };
    expect(step(away, idle, DT).status).toBe("playing");
  });

  it("gives the same result for the same seed", () => {
    const play = () => {
      let state = newGame(7);
      for (let i = 0; i < 1200; i++) state = step(state, autopilot(state), DT);
      return state;
    };
    expect(play()).toEqual(play());
  });

  it("can be completed with the player's controls", () => {
    const end = fullMission(1);
    expect(end.status).toBe("won");
    expect(end.delivered).toBeGreaterThanOrEqual(CAPTIVES_REQUIRED);
  });
});

describe("autopilot priorities", () => {
  it("looks for fuel before fighting", () => {
    const state = {
      ...sandbox([["flak", { x: 0, z: 20 }]], { fuel: 10 }),
      pickups: [{ id: 9, kind: "fuel" as const, pos: { x: 30, z: 0 } }],
    };
    expect(chooseGoal(state)).toEqual({ kind: "hover", pos: { x: 30, z: 0 } });
  });

  it("heads home when hurt and no armour is left", () => {
    expect(chooseGoal(sandbox([], { armour: 50 }))).toEqual({ kind: "hover", pos: BASE });
  });
});

describe("maths", () => {
  it("takes the short way round", () => {
    expect(angleDiff(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
    expect(angleDiff(-3, 3)).toBeCloseTo(6 - Math.PI * 2);
  });

  it("measures to a segment, including a zero-length one", () => {
    const o = { x: 0, z: 0 };
    expect(segmentDistance({ x: 5, z: 1 }, o, { x: 10, z: 0 })).toBe(1);
    expect(segmentDistance({ x: 3, z: 4 }, o, o)).toBe(5);
  });

  it("generates repeatable values between 0 and 1", () => {
    const [a, next] = random(1);
    expect(random(1)[0]).toBe(a);
    expect(random(next)[0]).not.toBe(a);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
  });
});
