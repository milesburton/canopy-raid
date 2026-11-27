import { describe, expect, it } from "vitest";
import { fly, service, winch } from "../src/sim/heli.ts";
import { BASE } from "../src/sim/mission.ts";
import { ARMOUR_CRATE, HELI, WEAPONS, WORLD_HALF } from "../src/sim/rules.ts";
import type { Heli, PickupKind, State } from "../src/sim/types.ts";
import { DT, idle, run, sandbox } from "./helpers.ts";

const flyFor = (heli: Heli, seconds: number, input = idle): Heli => {
  let current = heli;
  for (let t = 0; t < seconds; t += DT) current = fly(current, input, DT);
  return current;
};

describe("flight", () => {
  it("accelerates forwards along the heading and levels off near top speed", () => {
    const heli = flyFor(sandbox().heli, 3, { ...idle, thrust: 1 });
    expect(heli.pos.z).toBeGreaterThan(50);
    expect(Math.abs(heli.pos.x)).toBeLessThan(0.001);
    expect(heli.vel.z).toBeGreaterThan(26);
    expect(heli.vel.z).toBeLessThanOrEqual(HELI.acceleration / HELI.drag);
  });

  it("turns right towards negative x and strafes the same way", () => {
    const turned = flyFor(sandbox().heli, 0.5, { ...idle, turn: 1 });
    expect(turned.heading).toBeLessThan(0);
    const slid = flyFor(sandbox().heli, 1, { ...idle, strafe: 1 });
    expect(slid.pos.x).toBeLessThan(-5);
    expect(Math.abs(slid.pos.z)).toBeLessThan(0.001);
  });

  it("coasts to a stop", () => {
    const moving = { ...sandbox().heli, vel: { x: 0, z: 20 } };
    expect(flyFor(moving, 3).vel.z).toBeLessThan(0.2);
  });

  it("burns more fuel under power than hovering", () => {
    const hover = flyFor(sandbox().heli, 10);
    const powered = flyFor(sandbox().heli, 10, { ...idle, thrust: 1 });
    expect(hover.fuel).toBeLessThan(HELI.fuel);
    expect(powered.fuel).toBeLessThan(hover.fuel);
  });

  it("cannot leave the map", () => {
    const edge = { ...sandbox().heli, pos: { x: 0, z: WORLD_HALF - 1 } };
    expect(flyFor(edge, 2, { ...idle, thrust: 1 }).pos.z).toBe(WORLD_HALF);
  });
});

const over = (kind: PickupKind, heli: Partial<Heli> = {}): State => ({
  ...sandbox([], heli),
  pickups: [{ id: 5, kind, pos: { x: 1, z: 1 } }],
});

const lift = (state: State, seconds: number) =>
  run(state, seconds, idle, (s, _, dt) => winch(s, dt));

describe("winch", () => {
  it("takes a moment, then refuels", () => {
    const half = lift(over("fuel", { fuel: 10 }), 0.5);
    expect(half.heli.winch?.progress).toBeGreaterThan(0.4);
    expect(half.heli.fuel).toBe(10);
    const done = lift(over("fuel", { fuel: 10 }), 1.1);
    expect(done.heli.fuel).toBe(HELI.fuel);
    expect(done.pickups).toHaveLength(0);
  });

  it("does nothing while flying fast", () => {
    const fast = lift(over("fuel", { vel: { x: 20, z: 0 } }), 2);
    expect(fast.pickups).toHaveLength(1);
    expect(fast.heli.winch).toBeNull();
  });

  it("restocks ammunition and patches armour", () => {
    const empty = { cannon: 0, rocket: 0, missile: 0 };
    expect(lift(over("ammo", { ammo: empty }), 1.1).heli.ammo.missile).toBe(WEAPONS.missile.ammo);
    expect(lift(over("armour", { armour: 100 }), 1.1).heli.armour).toBe(100 + ARMOUR_CRATE);
  });

  it("seats captives until the cabin is full", () => {
    expect(lift(over("captive"), 1.1).heli.passengers).toBe(1);
    const full = lift(over("captive", { passengers: HELI.seats }), 2);
    expect(full.pickups).toHaveLength(1);
  });
});

describe("base pad", () => {
  const home = (heli: Partial<Heli>) => sandbox([], { pos: BASE, ...heli });

  it("unloads passengers, scores them and repairs", () => {
    const after = service(home({ passengers: 2, armour: 100 }), DT);
    expect(after.delivered).toBe(2);
    expect(after.heli.passengers).toBe(0);
    expect(after.heli.armour).toBeGreaterThan(300);
    expect(after.score).toBe(1000);
  });

  it("refuels slowly while hovering", () => {
    const after = run(home({ fuel: 20 }), 1, idle, (s, _, dt) => service(s, dt));
    expect(after.heli.fuel).toBeGreaterThan(40);
    expect(after.heli.fuel).toBeLessThan(HELI.fuel);
  });

  it("ignores aircraft that are elsewhere", () => {
    const away = sandbox([], { fuel: 20 });
    expect(service(away, 1)).toBe(away);
  });
});
