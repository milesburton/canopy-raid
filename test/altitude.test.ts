import { describe, expect, it } from "vitest";
import { STRUCTURES, toWorld } from "../src/sim/base.ts";
import { floorAt, forest, riverDistance, roadCrossings } from "../src/sim/forest.ts";
import { descendHint, fly, lowEnough, winch } from "../src/sim/heli.ts";
import { BASE } from "../src/sim/mission.ts";
import { ALTITUDE, HELI, WINCH, WORLD_HALF } from "../src/sim/rules.ts";
import type { Heli, Input, State, Vec } from "../src/sim/types.ts";
import { enemies, shots } from "../src/sim/weapons.ts";
import { DT, idle, run, sandbox } from "./helpers.ts";

const flyFor = (heli: Heli, seconds: number, input: Input): Heli => {
  let current = heli;
  for (let t = 0; t < seconds; t += DT) current = fly(current, input, DT);
  return current;
};
const at = (pos: Vec, height: number): Heli => ({
  ...sandbox().heli,
  pos,
  altitude: height,
  selected: height,
});
const up: Input = { ...idle, climb: 1 };
const down: Input = { ...idle, climb: -1 };

/** The tallest tree, so the floor there is well above ground level. */
const tall = forest()
  .filter((t) => !t.palm && Math.hypot(t.pos.x, t.pos.z) < WORLD_HALF - 10)
  .sort((a, b) => b.size - a.size)[0];
const wood = tall?.pos ?? BASE;

describe("height", () => {
  it("climbs and descends between the limits", () => {
    expect(flyFor(at(BASE, 10), 5, up).altitude).toBe(ALTITUDE.max);
    expect(flyFor(at(BASE, 10), 5, down).altitude).toBe(ALTITUDE.min);
  });

  it("holds steady with no input", () => {
    expect(flyFor(at(BASE, 15), 2, idle).altitude).toBe(15);
  });

  it("keeps clearings low and forest high", () => {
    expect(floorAt(BASE)).toBe(ALTITUDE.min);
    expect(floorAt(wood)).toBeGreaterThan(ALTITUDE.samFloor);
  });

  it("is pushed up by trees, then settles back to the chosen height", () => {
    const over = flyFor(at(wood, ALTITUDE.min), 1, down);
    expect(over.altitude).toBeCloseTo(floorAt(wood));
    expect(over.selected).toBe(ALTITUDE.min);
    expect(flyFor({ ...over, pos: BASE }, 3, idle).altitude).toBe(ALTITUDE.min);
  });

  it("climbs at once from above the trees", () => {
    const held = flyFor(at(wood, ALTITUDE.min), 1, down);
    expect(flyFor(held, 0.2, up).altitude).toBeGreaterThan(held.altitude + 1);
  });
});

const over = (pos: Vec, height: number): State => ({
  ...sandbox([], at(pos, height)),
  pickups: [{ id: 5, kind: "captive", pos }],
});
const lift = (state: State) => run(state, WINCH.seconds + 0.2, idle, (s, _, dt) => winch(s, dt));

describe("winching and landing", () => {
  it("needs the aircraft to be low, and says so", () => {
    const high = over(BASE, 18);
    expect(lift(high).heli.passengers).toBe(0);
    expect(descendHint(high)).toBe("Descend to winch (F)");
    expect(lift(over(BASE, 6)).heli.passengers).toBe(1);
    expect(descendHint(over(BASE, 6))).toBeNull();
  });

  it("still reaches someone stranded under tall trees", () => {
    const stranded = over(wood, floorAt(wood));
    expect(lowEnough(stranded.heli)).toBe(true);
    expect(lift(stranded).heli.passengers).toBe(1);
  });

  it("asks a loaded aircraft over the pad to land", () => {
    const loaded = sandbox([], { ...at(BASE, 18), passengers: 1 });
    expect(descendHint(loaded)).toBe("Descend to land (F)");
    expect(descendHint(sandbox([], at(BASE, 18)))).toBeNull();
  });
});

const defend = (s: State, _: Input, dt: number) => shots(enemies(s, dt), dt);
const exposed = (kind: "rifleman" | "flak" | "sam", height: number) => {
  const state = sandbox([[kind, { x: 0, z: 25 }]], { altitude: height, selected: height });
  return run(state, 6, idle, defend).heli.armour < HELI.armour;
};

describe("height in combat", () => {
  it("puts rifles out of reach above their ceiling", () => {
    expect(exposed("rifleman", 10)).toBe(true);
    expect(exposed("rifleman", ALTITUDE.gunCeiling + 2)).toBe(false);
  });

  it("hides a low aircraft from missile sites", () => {
    expect(exposed("sam", 12)).toBe(true);
    expect(exposed("sam", ALTITUDE.samFloor - 2)).toBe(false);
  });

  it("lets flak reach any height", () => {
    expect(exposed("flak", ALTITUDE.max)).toBe(true);
  });

  it("shakes off a missile already in the air", () => {
    const base = sandbox([], { altitude: ALTITUDE.min, selected: ALTITUDE.min });
    const missile = {
      id: 1,
      kind: "sam" as const,
      side: "enemy" as const,
      pos: { x: 20, z: 20 },
      vel: { x: 0, z: -34 },
      ttl: 2,
      damage: 70,
      targetId: null,
    };
    const after = shots({ ...base, shots: [missile] }, DT);
    expect(after.shots[0]?.vel).toEqual(missile.vel);
  });
});

describe("the base", () => {
  it("keeps the landing pad clear", () => {
    for (let a = 0; a < Math.PI * 2; a += 0.4) {
      const edge = { x: BASE.x + Math.sin(a) * 8.5, z: BASE.z + Math.cos(a) * 8.5 };
      expect(floorAt(edge)).toBe(ALTITUDE.min);
    }
  });

  it("holds aircraft above its buildings", () => {
    const tower = STRUCTURES.find((s) => s.kind === "tower");
    const pos = toWorld(tower?.x ?? 0, tower?.z ?? 0);
    expect(floorAt(pos)).toBeGreaterThanOrEqual((tower?.height ?? 0) + ALTITUDE.clearance);
  });
});

describe("tracks", () => {
  it("bridges the river where a track crosses it", () => {
    const crossings = roadCrossings();
    expect(crossings.length).toBeGreaterThan(0);
    for (const c of crossings) expect(riverDistance(c.pos)).toBeLessThan(0.001);
  });
});
