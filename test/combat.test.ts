import { describe, expect, it } from "vitest";
import { HELI, UNITS, WEAPONS } from "../src/sim/rules.ts";
import { step } from "../src/sim/step.ts";
import type { State, Unit } from "../src/sim/types.ts";
import { enemies, lockOn, playerFire, shots } from "../src/sim/weapons.ts";
import { DT, idle, run, sandbox } from "./helpers.ts";

const combat = (s: State, input: typeof idle, dt: number) => shots(playerFire(s, input, dt), dt);

describe("player weapons", () => {
  it("uses ammunition at the weapon's rate", () => {
    const after = run(sandbox(), 1, { ...idle, rocket: true }, combat);
    expect(after.heli.ammo.rocket).toBe(WEAPONS.rocket.ammo - 3);
  });

  it("cannot fire when empty", () => {
    const empty = sandbox([], { ammo: { cannon: 0, rocket: 0, missile: 0 } });
    expect(playerFire(empty, { ...idle, cannon: true }, DT).shots).toHaveLength(0);
  });

  it("destroys a rifleman with the cannon and scores it", () => {
    const state = sandbox([["rifleman", { x: 2, z: 20 }]]);
    const after = run(state, 1, { ...idle, cannon: true }, combat);
    expect(after.units).toHaveLength(0);
    expect(after.score).toBe(UNITS.rifleman.score);
  });

  it("steers a missile onto an off-axis target", () => {
    const state = sandbox([["flak", { x: 25, z: 40 }]]);
    const fired = playerFire(state, { ...idle, missile: true }, DT);
    expect(fired.shots[0]?.targetId).toBe(1);
    expect(run(fired, 1.8, idle, combat).units).toHaveLength(0);
  });

  it("hurts neighbours with a rocket blast", () => {
    const state = sandbox([
      ["rifleman", { x: 0, z: 30 }],
      ["rifleman", { x: 3, z: 31 }],
    ]);
    const after = run(playerFire(state, { ...idle, rocket: true }, DT), 1, idle, combat);
    expect(after.units).toHaveLength(0);
  });

  it("prefers a gun emplacement to a hut and ignores what is behind", () => {
    const state = sandbox([
      ["hut", { x: 0, z: 20 }],
      ["flak", { x: 0, z: 30 }],
      ["flak", { x: 0, z: -10 }],
    ]);
    expect(lockOn(state, "cannon")?.id).toBe(2);
    expect(lockOn(sandbox(), "cannon")).toBeUndefined();
  });

  it("releases four captives when the cage breaks", () => {
    const state = sandbox([["cage", { x: 0, z: 20 }]]);
    const after = run(state, 1, { ...idle, cannon: true }, combat);
    expect(after.pickups.filter((p) => p.kind === "captive")).toHaveLength(4);
    expect(new Set(after.pickups.map((p) => p.id)).size).toBe(4);
  });
});

describe("enemies", () => {
  const defend = (s: State, _: typeof idle, dt: number) => shots(enemies(s, dt), dt);

  it("fire on an aircraft in range and damage it", () => {
    const after = run(sandbox([["flak", { x: 0, z: 25 }]]), 4, idle, defend);
    expect(after.heli.armour).toBeLessThan(HELI.armour);
  });

  it("hold fire out of range", () => {
    const after = run(sandbox([["flak", { x: 0, z: 150 }]]), 4, idle, defend);
    expect(after.heli.armour).toBe(HELI.armour);
    expect(after.shots).toHaveLength(0);
  });

  it("give missile sites longer reach while radar stands", () => {
    const sam = ["sam", { x: 0, z: 65 }] as const;
    expect(run(sandbox([sam]), 3, idle, defend).heli.armour).toBe(HELI.armour);
    const linked = run(sandbox([sam, ["radar", { x: 150, z: 150 }]]), 3, idle, defend);
    expect(linked.heli.armour).toBeLessThan(HELI.armour);
  });

  it("drive trucks around their patrol", () => {
    const base = sandbox([["truck", { x: 100, z: 100 }]]);
    const route = [
      { x: 100, z: 100 },
      { x: 114, z: 100 },
    ];
    const state = { ...base, units: base.units.map((u): Unit => ({ ...u, route })) };
    const after = run(state, 1, idle, defend);
    expect(after.units[0]?.pos.x).toBeGreaterThan(104);
    expect(run(state, 5, idle, defend).units[0]?.leg).toBeDefined();
  });
});

describe("crashing", () => {
  it("costs a life, restores the aircraft and leaves passengers at the wreck", () => {
    const state = sandbox([], { armour: 0, passengers: 2 });
    const down = step(state, idle, DT);
    expect(down.status).toBe("crashed");
    const back = run(down, 3, idle, step);
    expect(back.status).toBe("playing");
    expect(back.lives).toBe(HELI.lives - 1);
    expect(back.heli.armour).toBe(HELI.armour);
    expect(back.pickups.filter((p) => p.kind === "captive")).toHaveLength(2);
  });

  it("ends the game when the last aircraft runs out of fuel", () => {
    const state = { ...sandbox([], { fuel: 0.001 }), lives: 1 };
    const after = run(state, 4, idle, step);
    expect(after.status).toBe("lost");
    expect(step(after, idle, DT).events).toHaveLength(0);
  });
});
