import { fly, lowEnough, service, winch } from "./heli.ts";
import { add, vec } from "./math.ts";
import { atBase, freshHeli, objectives } from "./mission.ts";
import { CRASH_SECONDS } from "./rules.ts";
import type { Input, Pickup, State } from "./types.ts";
import { enemies, patrol, playerFire, shots } from "./weapons.ts";

const crash = (state: State, reason: string): State => ({
  ...state,
  status: "crashed",
  crashTimer: CRASH_SECONDS,
  events: [
    ...state.events,
    { type: "explosion", pos: state.heli.pos, size: 5 },
    { type: "message", text: reason },
  ],
});

/** While the wreck burns the world carries on: trucks drive and rounds already fired land. */
const aftermath = (state: State, dt: number): State =>
  shots(
    {
      ...state,
      units: state.units.map((u) => patrol(u, dt)),
      // Enemy fire has nothing left to hit.
      shots: state.shots.filter((s) => s.side === "player"),
    },
    dt,
  );

/** After a crash, passengers wait at the wreck and a new aircraft starts at base. */
const recover = (state: State, dt: number): State => {
  const crashTimer = state.crashTimer - dt;
  if (crashTimer > 0) return { ...state, crashTimer };
  const lives = state.lives - 1;
  if (lives <= 0) return { ...state, status: "lost", lives: 0, crashTimer: 0 };
  const stranded: Pickup[] = Array.from({ length: state.heli.passengers }, (_, i) => ({
    id: state.nextId + i,
    kind: "captive",
    pos: add(state.heli.pos, vec((i % 3) * 3 - 3, Math.floor(i / 3) * 3)),
  }));
  return {
    ...state,
    status: "playing",
    lives,
    crashTimer: 0,
    heli: freshHeli(),
    shots: [],
    pickups: [...state.pickups, ...stranded],
    nextId: state.nextId + stranded.length,
  };
};

const finish = (state: State): State => {
  const outstanding = objectives(state).filter((o) => o.id !== "return" && !o.done);
  if (outstanding.length > 0 || !atBase(state) || !lowEnough(state.heli)) return state;
  return {
    ...state,
    status: "won",
    score: state.score + state.lives * 1000,
    events: [...state.events, { type: "message", text: "Mission complete" }],
  };
};

/** Advances the game by `dt` seconds. */
export const step = (previous: State, input: Input, dt: number): State => {
  if (previous.status === "won" || previous.status === "lost") return { ...previous, events: [] };
  const state: State = { ...previous, time: previous.time + dt, events: [] };
  if (state.status === "crashed") return recover(aftermath(state, dt), dt);
  const flown = { ...state, heli: fly(state.heli, input, dt) };
  const fought = shots(enemies(playerFire(flown, input, dt), dt), dt);
  if (fought.heli.armour <= 0) return crash(fought, "Shot down");
  if (fought.heli.fuel <= 0) return crash(fought, "Out of fuel");
  return finish(service(winch(fought, dt), dt));
};
