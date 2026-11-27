import { add, clamp, distance, forward, length, rightOf, scale, vec } from "./math.ts";
import { atBase } from "./mission.ts";
import {
  ARMOUR_CRATE,
  ARMOUR_PER_RESCUE,
  BASE_PAD,
  HELI,
  PICKUP_LABELS,
  WEAPONS,
  WINCH,
  WORLD_HALF,
} from "./rules.ts";
import type { GameEvent, Heli, Input, Pickup, State } from "./types.ts";

export const fly = (heli: Heli, input: Input, dt: number): Heli => {
  const heading = heli.heading - input.turn * HELI.turnRate * dt;
  const push = add(
    scale(forward(heading), input.thrust * HELI.acceleration),
    scale(rightOf(heading), input.strafe * HELI.acceleration * HELI.strafeFactor),
  );
  const vel = scale(add(heli.vel, scale(push, dt)), Math.exp(-HELI.drag * dt));
  const moved = add(heli.pos, scale(vel, dt));
  const pos = vec(clamp(moved.x, -WORLD_HALF, WORLD_HALF), clamp(moved.z, -WORLD_HALF, WORLD_HALF));
  const throttle = Math.min(1, Math.abs(input.thrust) + Math.abs(input.strafe));
  const burn = (HELI.idleBurn + HELI.moveBurn * throttle) * dt;
  return { ...heli, heading, vel, pos, fuel: Math.max(0, heli.fuel - burn) };
};

const collect = (heli: Heli, pickup: Pickup): Heli => {
  switch (pickup.kind) {
    case "fuel":
      return { ...heli, fuel: HELI.fuel };
    case "ammo":
      return {
        ...heli,
        ammo: {
          cannon: WEAPONS.cannon.ammo,
          rocket: WEAPONS.rocket.ammo,
          missile: WEAPONS.missile.ammo,
        },
      };
    case "armour":
      return { ...heli, armour: Math.min(HELI.armour, heli.armour + ARMOUR_CRATE) };
    case "captive":
      return { ...heli, passengers: heli.passengers + 1 };
  }
};

/** Hovering slowly over something lowers the winch; holding still long enough lifts it. */
export const winch = (state: State, dt: number): State => {
  const { heli } = state;
  const slow = length(heli.vel) <= WINCH.maxSpeed;
  const target = slow
    ? state.pickups.find(
        (p) =>
          distance(p.pos, heli.pos) <= WINCH.reach &&
          (p.kind !== "captive" || heli.passengers < HELI.seats),
      )
    : undefined;
  if (!target) return { ...state, heli: { ...heli, winch: null } };
  const before = heli.winch?.pickupId === target.id ? heli.winch.progress : 0;
  const progress = before + dt / WINCH.seconds;
  if (progress < 1) {
    return { ...state, heli: { ...heli, winch: { pickupId: target.id, progress } } };
  }
  const events: readonly GameEvent[] = [
    ...state.events,
    { type: "pickup", kind: target.kind },
    { type: "message", text: PICKUP_LABELS[target.kind] },
  ];
  return {
    ...state,
    heli: { ...collect(heli, target), winch: null },
    pickups: state.pickups.filter((p) => p.id !== target.id),
    events,
  };
};

/** The base pad unloads passengers and slowly repairs and refuels. */
export const service = (state: State, dt: number): State => {
  const { heli } = state;
  if (!atBase(state) || length(heli.vel) > WINCH.maxSpeed) return state;
  const landed = heli.passengers;
  const repaired = heli.armour + BASE_PAD.armourPerSecond * dt + landed * ARMOUR_PER_RESCUE;
  const next: Heli = {
    ...heli,
    passengers: 0,
    armour: Math.min(HELI.armour, repaired),
    fuel: Math.min(HELI.fuel, heli.fuel + BASE_PAD.fuelPerSecond * dt),
  };
  if (landed === 0) return { ...state, heli: next };
  return {
    ...state,
    heli: next,
    delivered: state.delivered + landed,
    score: state.score + landed * 500,
    events: [...state.events, { type: "message", text: `${landed} delivered safely` }],
  };
};
