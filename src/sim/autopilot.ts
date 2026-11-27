import { angleDiff, bearing, distance, dot, forward, length, rightOf, sub } from "./math.ts";
import { BASE, currentObjective } from "./mission.ts";
import { ALTITUDE, CAPTIVES_REQUIRED, HELI, UNITS, WEAPONS } from "./rules.ts";
import type { Axis, Input, PickupKind, State, Unit, Vec } from "./types.ts";

/**
 * A simple computer pilot. It drives the demo mode and lets the tests prove that
 * the mission can be completed with the same controls a player has.
 */
type Goal =
  | { readonly kind: "attack"; readonly unit: Unit }
  | { readonly kind: "hover"; readonly pos: Vec };

const nearest = <T extends { readonly pos: Vec }>(from: Vec, items: readonly T[]): T | undefined =>
  [...items].sort((a, b) => distance(from, a.pos) - distance(from, b.pos))[0];

export const chooseGoal = (state: State): Goal => {
  const { heli } = state;
  const home: Goal = { kind: "hover", pos: BASE };
  const supply = (kind: PickupKind): Goal | undefined => {
    const found = nearest(
      heli.pos,
      state.pickups.filter((p) => p.kind === kind),
    );
    return found && { kind: "hover", pos: found.pos };
  };
  const attack = (units: readonly Unit[]): Goal | undefined => {
    const unit = nearest(heli.pos, units);
    return unit && { kind: "attack", unit };
  };

  if (heli.fuel < 40) return supply("fuel") ?? home;
  if (heli.armour < HELI.armour * 0.4) return supply("armour") ?? home;
  if (heli.ammo.rocket + heli.ammo.missile < 4) {
    const restock = supply("ammo");
    if (restock) return restock;
  }
  // Clear anything that shoots before it becomes a problem.
  const threats = state.units.filter((u) => UNITS[u.kind].weapon && distance(heli.pos, u.pos) < 45);
  const threat = attack(threats);
  if (threat) return threat;

  switch (currentObjective(state)?.id) {
    case "radar":
      return attack(state.units.filter((u) => u.kind === "radar")) ?? home;
    case "rescue": {
      const cage = attack(state.units.filter((u) => u.kind === "cage"));
      if (cage) return cage;
      const enough = state.delivered + heli.passengers >= CAPTIVES_REQUIRED;
      return enough ? home : (supply("captive") ?? home);
    }
    case "command":
      return attack(state.units.filter((u) => u.kind === "command")) ?? home;
    default:
      return home;
  }
};

const CRUISE = 12;

const axis = (value: number, dead: number): Axis => {
  if (value > dead) return 1;
  if (value < -dead) return -1;
  return 0;
};

/** Settles over a spot by nudging forwards, backwards and sideways. */
const settle = (state: State, target: Vec, climb: Axis): Input => {
  const { heli } = state;
  const error = sub(target, heli.pos);
  const nudge = (towards: Vec): Axis =>
    axis(dot(error, towards) * 1.2 - dot(heli.vel, towards), 0.6);
  return {
    turn: 0,
    climb,
    thrust: nudge(forward(heli.heading)),
    strafe: nudge(rightOf(heli.heading)),
    cannon: false,
    rocket: false,
    missile: false,
  };
};

export const autopilot = (state: State): Input => {
  const { heli } = state;
  const goal = chooseGoal(state);
  const target = goal.kind === "attack" ? goal.unit.pos : goal.pos;
  const range = distance(heli.pos, target);
  const off = angleDiff(heli.heading, bearing(heli.pos, target));
  // Come down to winch and to hide from missile sites; otherwise cruise.
  const hiding = goal.kind === "attack" && goal.unit.kind === "sam";
  const low = (goal.kind === "hover" && range < 30) || hiding;
  const climb = axis((low ? ALTITUDE.min : CRUISE) - heli.selected, 0.2);
  if (goal.kind === "hover" && range < 14) return settle(state, target, climb);
  const speed = dot(heli.vel, forward(heli.heading));
  const standOff = goal.kind === "attack" ? 34 : 0;
  const wanted = Math.min(26, Math.max(-12, (range - standOff) * 1.2));
  const facing = Math.abs(off) < 0.6;
  const thrust: Axis = facing ? axis(wanted - speed, 1) : axis(-speed, 4);
  // Right turn is positive input, which lowers the heading.
  const turn: Axis = axis(-off, 0.06);
  const attacking = goal.kind === "attack" && Math.abs(off) < 0.12;
  const kind = goal.kind === "attack" ? goal.unit.kind : null;
  const big = kind === "radar" || kind === "command" || kind === "sam";
  const medium = kind === "flak" || kind === "truck";
  const within = (weapon: "cannon" | "rocket" | "missile") =>
    range < WEAPONS[weapon].speed * WEAPONS[weapon].ttl * 0.9;
  const missile = attacking && big && heli.ammo.missile > 0 && within("missile");
  const rocket =
    attacking &&
    (medium || (big && heli.ammo.missile === 0)) &&
    heli.ammo.rocket > 0 &&
    within("rocket");
  const cannon = attacking && !missile && within("cannon");
  const dodging = goal.kind === "attack" && range < 55 && length(heli.vel) < HELI.acceleration;
  const strafe: Axis = dodging ? (Math.floor(state.time / 1.5) % 2 === 0 ? 1 : -1) : 0;
  return { turn, thrust, strafe, climb, cannon, rocket, missile };
};
