import {
  add,
  angleDiff,
  bearing,
  clamp,
  distance,
  forward,
  random,
  scale,
  segmentDistance,
  vec,
} from "./math.ts";
import { ALTITUDE, GUNNER_LEAD, HELI, UNITS, WEAPONS } from "./rules.ts";
import type { GameEvent, Input, PlayerWeapon, Shot, ShotKind, State, Unit, Vec } from "./types.ts";

/** The unit a weapon would lock onto: nearest the nose, within its cone and reach. */
export const lockOn = (state: State, weapon: PlayerWeapon): Unit | undefined => {
  const spec = WEAPONS[weapon];
  const reach = spec.speed * spec.ttl;
  const { pos, heading } = state.heli;
  const scored = state.units
    .map((unit) => ({
      unit,
      range: distance(pos, unit.pos),
      off: Math.abs(angleDiff(heading, bearing(pos, unit.pos))),
    }))
    .filter((c) => c.range <= reach && c.off <= spec.cone);
  // Weapons and objectives matter more than scenery.
  const cost = (c: (typeof scored)[number]) =>
    c.range + c.off * 40 + (c.unit.kind === "hut" ? 60 : 0);
  return [...scored].sort((a, b) => cost(a) - cost(b))[0]?.unit;
};

const fireOne = (state: State, input: Input, weapon: PlayerWeapon, dt: number): State => {
  const { heli } = state;
  const spec = WEAPONS[weapon];
  const cooling = Math.max(0, heli.cooldown[weapon] - dt);
  const fires = input[weapon] && cooling === 0 && heli.ammo[weapon] > 0;
  const cooldown = { ...heli.cooldown, [weapon]: fires ? spec.cooldown : cooling };
  if (!fires) return { ...state, heli: { ...heli, cooldown } };
  const target = lockOn(state, weapon);
  const angle = target ? bearing(heli.pos, target.pos) : heli.heading;
  const shot: Shot = {
    id: state.nextId,
    kind: weapon,
    side: "player",
    pos: add(heli.pos, scale(forward(heli.heading), 2)),
    vel: scale(forward(angle), spec.speed),
    ttl: spec.ttl,
    damage: spec.damage,
    targetId: spec.homing > 0 ? (target?.id ?? null) : null,
  };
  return {
    ...state,
    nextId: state.nextId + 1,
    heli: { ...heli, cooldown, ammo: { ...heli.ammo, [weapon]: heli.ammo[weapon] - 1 } },
    shots: [...state.shots, shot],
    events: [...state.events, { type: "fire", weapon }],
  };
};

export const playerFire = (state: State, input: Input, dt: number): State =>
  fireOne(fireOne(fireOne(state, input, "cannon", dt), input, "rocket", dt), input, "missile", dt);

const radarStanding = (state: State): boolean => state.units.some((u) => u.kind === "radar");

export const patrol = (unit: Unit, dt: number): Unit => {
  const goal = unit.route[unit.leg];
  const { speed } = UNITS[unit.kind];
  if (!goal || speed === 0) return unit;
  const left = distance(unit.pos, goal);
  if (left <= speed * dt) return { ...unit, pos: goal, leg: (unit.leg + 1) % unit.route.length };
  return { ...unit, pos: add(unit.pos, scale(forward(bearing(unit.pos, goal)), speed * dt)) };
};

export const enemies = (state: State, dt: number): State => {
  const radar = radarStanding(state);
  let { seed, nextId } = state;
  const shots: Shot[] = [];
  const events: GameEvent[] = [];
  const units = state.units.map((before) => {
    const unit = patrol(before, dt);
    const weapon = UNITS[unit.kind].weapon;
    if (!weapon) return unit;
    const cooling = Math.max(0, unit.cooldown - dt);
    const range = radar ? weapon.radarRange : weapon.range;
    const { altitude, pos } = state.heli;
    const reachable = altitude >= weapon.minAltitude && altitude <= weapon.maxAltitude;
    if (!reachable || distance(unit.pos, pos) > range) return { ...unit, cooldown: cooling };
    // Gunners lead a moving target; guided missiles steer for themselves.
    const flight = weapon.homing > 0 ? 0 : distance(unit.pos, state.heli.pos) / weapon.speed;
    const aim = bearing(unit.pos, add(state.heli.pos, scale(state.heli.vel, flight * GUNNER_LEAD)));
    if (cooling > 0) return { ...unit, aim, cooldown: cooling };
    const [roll, next] = random(seed);
    seed = next;
    const angle = aim + (roll * 2 - 1) * weapon.spread;
    shots.push({
      id: nextId++,
      kind: weapon.shot,
      side: "enemy",
      pos: unit.pos,
      vel: scale(forward(angle), weapon.speed),
      // Long enough to carry a little beyond the firing range.
      ttl: (range * 1.3) / weapon.speed,
      damage: weapon.damage,
      targetId: null,
    });
    events.push({ type: "fire", weapon: weapon.shot });
    return { ...unit, aim, cooldown: weapon.cooldown };
  });
  return {
    ...state,
    seed,
    nextId,
    units,
    shots: [...state.shots, ...shots],
    events: [...state.events, ...events],
  };
};

const steer = (shot: Shot, goal: Vec, rate: number, dt: number): Shot => {
  const speed = Math.hypot(shot.vel.x, shot.vel.z);
  const current = Math.atan2(shot.vel.x, shot.vel.z);
  const turn = clamp(angleDiff(current, bearing(shot.pos, goal)), -rate * dt, rate * dt);
  return { ...shot, vel: scale(forward(current + turn), speed) };
};

const guide = (state: State, shot: Shot, dt: number): Shot => {
  if (shot.kind === "sam") {
    // Diving below the radar horizon shakes the missile off.
    if (state.heli.altitude < ALTITUDE.samFloor) return shot;
    const rate = UNITS.sam.weapon?.homing ?? 0;
    return steer(shot, state.heli.pos, rate, dt);
  }
  const target = state.units.find((u) => u.id === shot.targetId);
  return target ? steer(shot, target.pos, WEAPONS.missile.homing, dt) : shot;
};

/** Applies damage to units, removing the dead and releasing anyone they held. */
export const damageUnits = (state: State, damage: ReadonlyMap<number, number>): State => {
  if (damage.size === 0) return state;
  const hurt = state.units.map((u) => ({ ...u, hp: u.hp - (damage.get(u.id) ?? 0) }));
  const dead = hurt.filter((u) => u.hp <= 0);
  let { nextId } = state;
  const freed = dead
    .filter((u) => u.kind === "cage")
    .flatMap((cage) =>
      [vec(-7, -3), vec(7, -2), vec(-3, 7), vec(4, -8)].map((offset) => ({
        id: nextId++,
        kind: "captive" as const,
        pos: add(cage.pos, offset),
      })),
    );
  const events: GameEvent[] = dead.map((u) => ({
    type: "explosion",
    pos: u.pos,
    size: UNITS[u.kind].radius,
  }));
  if (freed.length > 0)
    events.push({ type: "message", text: "The captives are out. Winch them up." });
  return {
    ...state,
    nextId,
    units: hurt.filter((u) => u.hp > 0),
    pickups: [...state.pickups, ...freed],
    score: state.score + dead.reduce((sum, u) => sum + UNITS[u.kind].score, 0),
    events: [...state.events, ...events],
  };
};

/**
 * Heights at which an enemy round can strike the aircraft: the same band its weapon engages.
 * Rifle rounds fall short of an aircraft that has climbed out of reach, and a missile that has
 * lost its lock passes over one that has dived below the radar.
 */
const reaches = (kind: ShotKind, altitude: number): boolean =>
  Object.values(UNITS).some(
    ({ weapon }) =>
      weapon?.shot === kind && altitude >= weapon.minAltitude && altitude <= weapon.maxAltitude,
  );

/** Moves every shot, resolving whatever it passes through on the way. */
export const shots = (state: State, dt: number): State => {
  const survivors: Shot[] = [];
  const events: GameEvent[] = [];
  const damage = new Map<number, number>();
  let armour = state.heli.armour;
  for (const original of state.shots) {
    const shot = guide(state, original, dt);
    const to = add(shot.pos, scale(shot.vel, dt));
    const ttl = shot.ttl - dt;
    if (shot.side === "enemy") {
      const struck =
        reaches(shot.kind, state.heli.altitude) &&
        segmentDistance(state.heli.pos, shot.pos, to) <= HELI.radius;
      if (struck) {
        armour -= shot.damage;
        events.push({ type: "hit", pos: state.heli.pos, target: "heli" });
      } else if (ttl > 0) survivors.push({ ...shot, pos: to, ttl });
      continue;
    }
    const struck = state.units
      .filter((u) => segmentDistance(u.pos, shot.pos, to) <= UNITS[u.kind].radius)
      .sort((a, b) => distance(shot.pos, a.pos) - distance(shot.pos, b.pos))[0];
    const spec = WEAPONS[shot.kind as PlayerWeapon];
    if (!struck && ttl > 0) {
      survivors.push({ ...shot, pos: to, ttl });
      continue;
    }
    const impact = struck?.pos ?? to;
    const blast = state.units.filter(
      (u) => u.id === struck?.id || distance(u.pos, impact) <= spec.splash,
    );
    for (const u of blast) damage.set(u.id, (damage.get(u.id) ?? 0) + shot.damage);
    if (spec.splash > 0) events.push({ type: "explosion", pos: impact, size: spec.splash / 2 });
    else if (struck) events.push({ type: "hit", pos: impact, target: "ground" });
  }
  return damageUnits(
    {
      ...state,
      heli: { ...state.heli, armour: Math.max(0, armour) },
      shots: survivors,
      events: [...state.events, ...events],
    },
    damage,
  );
};
