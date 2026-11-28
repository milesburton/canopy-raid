import * as THREE from "three";
import type { CameraMode } from "../instruments.ts";
import type { Detail } from "../settings.ts";
import { deckHeight } from "../sim/forest.ts";
import { distance, forward } from "../sim/math.ts";
import { groundHeight } from "../sim/relief.ts";
import { UNITS } from "../sim/rules.ts";
import type { Shot, ShotKind, State, UnitKind } from "../sim/types.ts";
import { lockOn } from "../sim/weapons.ts";
import { createTraffic, type Distances } from "./aircraft.ts";
import { buildBase } from "./base.ts";
import { createCameras } from "./cameras.ts";
import { createParticles } from "./effects.ts";
import { helicopter, pickupModel, release, unitModel, wreck } from "./models.ts";
import { buildSky, HAZE, SUN_DIRECTION } from "./sky.ts";
import { buildTerrain } from "./terrain.ts";

const HAZE_DENSITY = 0.00105;

/** Colour, thickness and length of each kind of round in flight. */
const SHOT_LOOK: Readonly<Record<ShotKind, readonly [string, number, number]>> = {
  cannon: ["#ffe2a0", 0.09, 3.4],
  rocket: ["#d8d4c8", 0.22, 1.8],
  missile: ["#e8e8e4", 0.26, 2.4],
  bullet: ["#ffb482", 0.08, 2.6],
  flak: ["#ffd0a0", 0.22, 1.6],
  sam: ["#f0ece4", 0.34, 3],
};
const BURNERS: ReadonlySet<ShotKind> = new Set(["missile", "sam", "rocket"]);

/** Where the locked target appears on screen. */
export type Target = {
  readonly x: number;
  readonly y: number;
  readonly kind: UnitKind;
  readonly range: number;
};

export type Sight = { readonly target: Target | null; readonly traffic: Distances };

export type View = {
  readonly render: (state: State, dt: number, mode: CameraMode) => Sight;
  readonly effects: (state: State) => void;
  readonly reset: () => void;
  readonly resize: () => void;
  readonly setDetail: (detail: Detail) => void;
};

/** Below this frame rate, automatic detail steps down. Above 30 so a capped 30 Hz display is fine. */
const SLOW_FRAME = 1 / 26;
/** Seconds ignored after a start, while shaders compile and the first frames stutter. */
const WARM_UP = 2;

export const createView = (canvas: HTMLCanvasElement): View => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = HAZE;
  const haze = new THREE.FogExp2(HAZE, HAZE_DENSITY);
  scene.fog = haze;
  const cameras = createCameras();

  scene.add(new THREE.HemisphereLight("#cadcf2", "#6a6444", 2.1));
  const sun = new THREE.DirectionalLight("#fff0d4", 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, far: 450 });
  const sky = buildSky();
  scene.add(sun, sun.target, sky);

  const heli = helicopter();
  const cable = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: "#f5f5f5" }),
  );
  cable.frustumCulled = false;
  const ring = (inner: number, colour: string) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(inner, 1, 28),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.85 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    return m;
  };
  const reticle = ring(0.84, "#ff5640");
  const winchRing = ring(0.78, "#8dffb0");
  const plumb = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({
      color: "#7dffea",
      transparent: true,
      opacity: 0.55,
      depthTest: false,
    }),
  );
  plumb.frustumCulled = false;
  const marker = ring(0.7, "#7dffea");
  marker.scale.setScalar(1.6);
  // Stays visible through the canopy.
  (marker.material as THREE.Material).depthTest = false;
  const terrain = buildTerrain();
  const traffic = createTraffic();
  const particles = createParticles(scene);
  scene.add(terrain.object, buildBase(), traffic.object);
  scene.add(heli, cable, plumb, marker, reticle, winchRing);

  const units = new Map<number, THREE.Group>();
  const pickups = new Map<number, THREE.Group>();
  const shots = new Map<number, { mesh: THREE.Mesh; ttl: number }>();
  let wrecks: THREE.Object3D[] = [];
  let clock = 0;
  let smokeDue = 0;

  const drop = (object: THREE.Object3D) => scene.remove(object);
  /** Removes a model for good, freeing its graphics memory. */
  const discard = (object: THREE.Object3D) => {
    drop(object);
    release(object);
  };

  /** Every round of one kind shares a shape and a paint, so firing allocates nothing on the GPU. */
  const shotLooks = new Map<ShotKind, { geometry: THREE.BoxGeometry; material: THREE.Material }>();
  const shotLook = (kind: ShotKind) => {
    const found = shotLooks.get(kind);
    if (found) return found;
    const [colour, width, long] = SHOT_LOOK[kind];
    const made = {
      geometry: new THREE.BoxGeometry(width, width, long),
      material: new THREE.MeshBasicMaterial({ color: colour }),
    };
    shotLooks.set(kind, made);
    return made;
  };

  /** Adds and removes models so the scene matches a list of things. */
  const sync = <T extends { readonly id: number }>(
    held: Map<number, THREE.Group>,
    items: readonly T[],
    make: (item: T) => THREE.Group,
    gone: (object: THREE.Group) => void,
  ) => {
    const present = new Set(items.map((i) => i.id));
    for (const [id, object] of held) {
      if (present.has(id)) continue;
      gone(object);
      discard(object);
      held.delete(id);
    }
    for (const item of items) {
      if (held.has(item.id)) continue;
      const object = make(item);
      held.set(item.id, object);
      scene.add(object);
    }
  };

  const drawShot = (shot: Shot, state: State) => {
    let entry = shots.get(shot.id);
    if (!entry) {
      const { geometry, material } = shotLook(shot.kind);
      const m = new THREE.Mesh(geometry, material);
      scene.add(m);
      entry = { mesh: m, ttl: shot.ttl };
      shots.set(shot.id, entry);
    }
    const travelled = 1 - shot.ttl / entry.ttl;
    // Player fire dives to the ground; enemy fire climbs to the aircraft.
    const near = distance(shot.pos, state.heli.pos);
    const { altitude } = state.heli;
    const above =
      shot.side === "player"
        ? altitude - 1 - Math.min(1, travelled * 2) * (altitude - 2.5)
        : 2 + (altitude - 2) * Math.max(0, 1 - near / 30);
    const y = groundHeight(shot.pos) + above;
    entry.mesh.position.set(shot.pos.x, y, shot.pos.z);
    entry.mesh.rotation.y = Math.atan2(shot.vel.x, shot.vel.z);
    if (BURNERS.has(shot.kind) && Math.random() < 0.8) {
      const at = { x: shot.pos.x, y, z: shot.pos.z };
      particles.add({ ...at, colour: "#ffc070", size: 0.9, life: 0.12, glow: true });
      particles.add({ ...at, colour: "#d4d2ca", size: 0.8, life: 1.1, rise: 0.6, opacity: 0.55 });
    }
  };

  /** Burning wreckage sends up columns of smoke. */
  const smoke = (state: State, dt: number) => {
    smokeDue -= dt;
    if (smokeDue > 0 || canvas.dataset.detail === "reduced") return;
    smokeDue = 0.35;
    for (const object of wrecks) {
      const { x, y, z } = object.position;
      if (Math.hypot(x - state.heli.pos.x, z - state.heli.pos.z) > 350) continue;
      particles.add({
        x: x + (Math.random() - 0.5) * 2,
        y: y + 1.5,
        z: z + (Math.random() - 0.5) * 2,
        colour: "#2e2b28",
        size: 3,
        life: 5,
        rise: 4.5,
        opacity: 0.6,
      });
    }
  };

  let timed = 0;
  let frames = 0;
  let warming = WARM_UP;
  let detail: Detail = "auto";
  let reduced = false;
  /** Slow machines lose shadows, distant trees and fine resolution. */
  const lower = (on: boolean) => {
    reduced = on;
    if (on) terrain.reduce();
    else terrain.restore();
    sun.castShadow = !on;
    renderer.setPixelRatio(on ? 0.75 : Math.min(window.devicePixelRatio, 2));
    canvas.dataset.detail = on ? "reduced" : "full";
  };
  const watchSpeed = (dt: number) => {
    if (detail !== "auto" || reduced || dt <= 0) return;
    if (warming > 0) {
      warming -= dt;
      return;
    }
    timed += dt;
    frames += 1;
    if (timed < 3 || frames < 10) return;
    if (timed / frames > SLOW_FRAME) lower(true);
    timed = 0;
    frames = 0;
  };

  const explode = (x: number, z: number, size: number) => {
    const ground = groundHeight({ x, z });
    const jitter = () => (Math.random() - 0.5) * size * 1.3;
    const scatter = () => ({
      x: x + jitter(),
      y: ground + 0.5 + Math.random() * size,
      z: z + jitter(),
    });
    particles.add({ ...scatter(), colour: "#fff1c8", size: size * 2.4, life: 0.18, glow: true });
    for (let i = 0; i < 8; i++) {
      const colour = i % 2 ? "#ff7a1e" : "#ffb64a";
      const burn = 0.35 + Math.random() * 0.4;
      particles.add({ ...scatter(), colour, size: size * 0.9, life: burn, rise: 3, glow: true });
    }
    for (let i = 0; i < 7; i++) {
      const colour = i % 3 ? "#3a352f" : "#6e6152";
      const life = 1.6 + Math.random() * 1.8;
      particles.add({ ...scatter(), colour, size: size * 1.1, life, rise: 3.5, opacity: 0.75 });
    }
  };

  const projected = new THREE.Vector3();
  const sight = (state: State, camera: THREE.Camera, down: boolean): Target | null => {
    const target = down ? undefined : (lockOn(state, "cannon") ?? lockOn(state, "missile"));
    reticle.visible = false;
    if (!target) return null;
    const y = groundHeight(target.pos);
    reticle.position.set(target.pos.x, y + 0.5, target.pos.z);
    reticle.scale.setScalar(UNITS[target.kind].radius + 1.2);
    projected.set(target.pos.x, y + 2, target.pos.z).project(camera);
    if (projected.z > 1 || Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) return null;
    return {
      x: ((projected.x + 1) / 2) * canvas.clientWidth,
      y: ((1 - projected.y) / 2) * canvas.clientHeight,
      kind: target.kind,
      range: distance(state.heli.pos, target.pos),
    };
  };

  return {
    effects: (state) => {
      for (const event of state.events) {
        if (event.type === "explosion") explode(event.pos.x, event.pos.z, event.size);
        else if (event.type === "hit") {
          const atHeli = event.target === "heli";
          const y = groundHeight(event.pos) + (atHeli ? state.heli.altitude : 1.5);
          const at = { x: event.pos.x, y, z: event.pos.z };
          particles.add({ ...at, colour: "#ffd98a", size: 1.3, life: 0.16, glow: true });
        }
      }
    },
    reset: () => {
      for (const held of [units, pickups]) {
        for (const object of held.values()) discard(object);
        held.clear();
      }
      for (const { mesh: m } of shots.values()) drop(m);
      shots.clear();
      for (const object of wrecks) discard(object);
      wrecks = [];
      particles.clear();
      cameras.reset();
      warming = WARM_UP;
      timed = 0;
      frames = 0;
    },
    setDetail: (next) => {
      detail = next;
      timed = 0;
      frames = 0;
      warming = WARM_UP;
      lower(next === "reduced");
    },
    resize: () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      renderer.setSize(w, h, false);
      cameras.resize(w, h);
    },
    render: (state, dt, mode) => {
      clock += dt;
      watchSpeed(dt);
      sync(
        units,
        state.units,
        (u) => unitModel(u.kind),
        (object) => {
          const w = wreck((object.userData.radius as number | undefined) ?? 2);
          w.position.copy(object.position);
          wrecks.push(w);
          scene.add(w);
        },
      );
      for (const unit of state.units) {
        const object = units.get(unit.id);
        if (!object) continue;
        object.userData.radius = UNITS[unit.kind].radius;
        if (unit.kind === "truck") {
          const goal = unit.route[unit.leg];
          if (goal) object.rotation.y = Math.atan2(goal.x - unit.pos.x, goal.z - unit.pos.z);
        }
        // Trucks cross the river on the bridge decks.
        const deck = unit.kind === "truck" ? deckHeight(unit.pos) : 0;
        object.position.set(unit.pos.x, groundHeight(unit.pos) + deck, unit.pos.z);
        const turret = object.getObjectByName("turret");
        if (turret) turret.rotation.y = unit.aim - object.rotation.y;
        const dish = object.getObjectByName("dish");
        if (dish) dish.rotation.y = clock * 1.4;
      }
      sync(
        pickups,
        state.pickups,
        (p) => pickupModel(p.kind),
        () => undefined,
      );
      for (const pickup of state.pickups) {
        const object = pickups.get(pickup.id);
        object?.position.set(pickup.pos.x, groundHeight(pickup.pos), pickup.pos.z);
        const arm = object?.getObjectByName("arm");
        if (arm) arm.rotation.z = Math.sin(clock * 8 + pickup.id) * 0.6;
      }
      const live = new Set(state.shots.map((s) => s.id));
      for (const [id, entry] of shots) {
        if (live.has(id)) continue;
        drop(entry.mesh);
        shots.delete(id);
      }
      for (const shot of state.shots) drawShot(shot, state);
      smoke(state, dt);
      particles.update(dt);

      const { pos, heading, vel, winch, altitude } = state.heli;
      const down = state.status === "crashed" || state.status === "lost";
      const land = groundHeight(pos);
      const y = land + altitude + Math.sin(clock * 2.2) * 0.12;
      const planView = mode === "overhead";
      heli.visible = !down && mode !== "cockpit";
      heli.position.set(pos.x, y, pos.z);
      heli.scale.setScalar(planView ? 1.3 : 1);
      // From above, a line to the ground shows where the aircraft is and how high.
      plumb.visible = marker.visible = !down && planView;
      plumb.geometry.setFromPoints([
        new THREE.Vector3(pos.x, y - 1, pos.z),
        new THREE.Vector3(pos.x, land + 0.4, pos.z),
      ]);
      marker.position.set(pos.x, land + 0.5, pos.z);
      const ahead = forward(heading);
      // Lean into the direction of travel.
      const pitch = (vel.x * ahead.x + vel.z * ahead.z) * 0.007;
      const roll = (vel.x * ahead.z - vel.z * ahead.x) * 0.008;
      heli.rotation.set(pitch, heading, -roll, "YXZ");
      const rotor = heli.getObjectByName("rotor");
      if (rotor) rotor.rotation.y += dt * 27;
      const tail = heli.getObjectByName("tail");
      if (tail) tail.rotation.x += dt * 40;

      const camera = cameras.aim(mode, state.heli, y, dt);
      const target = sight(state, camera, down);
      reticle.visible = planView && target !== null;
      const lifting = winch && state.pickups.find((p) => p.id === winch.pickupId);
      cable.visible = Boolean(lifting);
      winchRing.visible = Boolean(lifting) && planView;
      if (lifting && winch) {
        const hook = groundHeight(lifting.pos);
        cable.geometry.setFromPoints([
          new THREE.Vector3(pos.x, y - 1, pos.z),
          new THREE.Vector3(lifting.pos.x, hook + 1.5, lifting.pos.z),
        ]);
        winchRing.position.set(lifting.pos.x, hook + 0.5, lifting.pos.z);
        winchRing.scale.setScalar(1 + 4 * (1 - winch.progress));
      }

      haze.density = planView ? 0 : HAZE_DENSITY;
      sky.visible = !planView;
      sky.position.copy(camera.position);
      // Shadows are drawn round the ground ahead.
      const centre = new THREE.Vector3(pos.x + ahead.x * 40, land, pos.z + ahead.z * 40);
      sun.position.copy(centre).addScaledVector(SUN_DIRECTION, 200);
      sun.target.position.copy(centre);
      terrain.update(dt, heli.position);
      const distances = traffic.update(state.time, camera.position, dt);
      renderer.render(scene, camera);
      return { target, traffic: distances };
    },
  };
};
