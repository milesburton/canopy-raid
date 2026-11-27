import { makeUnit, newGame } from "../src/sim/mission.ts";
import type { Heli, Input, State, UnitKind, Vec } from "../src/sim/types.ts";

export const DT = 1 / 60;

export const idle: Input = {
  turn: 0,
  thrust: 0,
  strafe: 0,
  climb: 0,
  cannon: false,
  rocket: false,
  missile: false,
};

/** An empty stretch of jungle with the aircraft at the origin, heading along +z. */
export const sandbox = (
  units: readonly (readonly [UnitKind, Vec])[] = [],
  heli: Partial<Heli> = {},
): State => {
  const game = newGame();
  return {
    ...game,
    units: units.map(([kind, pos], i) => makeUnit(i + 1, kind, pos)),
    pickups: [],
    heli: { ...game.heli, pos: { x: 0, z: 0 }, heading: 0, ...heli },
    nextId: 1000,
  };
};

export const run = (
  state: State,
  seconds: number,
  input: Input = idle,
  advance: (s: State, i: Input, dt: number) => State = (s) => s,
): State => {
  let current = state;
  for (let t = 0; t < seconds; t += DT) current = advance(current, input, DT);
  return current;
};
