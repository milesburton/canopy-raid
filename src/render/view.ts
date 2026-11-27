import * as THREE from "three";
import { forward } from "../sim/math.ts";
import { BASE } from "../sim/mission.ts";
import { ALTITUDE, UNITS } from "../sim/rules.ts";
import type { Shot, ShotKind, State } from "../sim/types.ts";
import { lockOn } from "../sim/weapons.ts";
import { buildBase } from "./base.ts";
import { helicopter, pickupModel, unitModel, wreck } from "./models.ts";
import { buildTerrain } from "./terrain.ts";

const VIEW_HALF_HEIGHT = 38;
const CAMERA_OFFSET = new THREE.Vector3(-90, 105, -90);

const SHOT_LOOK: Readonly<Record<ShotKind, readonly [string, number, number]>> = {
  cannon: ["#ffe9a3", 0.18, 1.8],
  rocket: ["#ffb347", 0.32, 2.4],
  missile: ["#ffffff", 0.42, 3],
  bullet: ["#ff7a5c", 0.22, 1.2],
  flak: ["#ff4d2e", 0.4, 1.4],
  sam: ["#ff2e88", 0.55, 3.4],
};

type Puff = { mesh: THREE.Mesh; age: number; life: number; size: number; rise: number };

export type View = {
  readonly render: (state: State, dt: number) => void;
  readonly effects: (state: State) => void;
  readonly reset: () => void;
  readonly resize: () => void;
};

export const createView = (canvas: HTMLCanvasElement): View => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#1d3a1c");
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);

  scene.add(new THREE.HemisphereLight("#cfe6ff", "#54502f", 1.7));
  const sun = new THREE.DirectionalLight("#ffe6bd", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, far: 300 });
  scene.add(sun, sun.target);

  const heli = helicopter();
  heli.scale.setScalar(1.3);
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
  scene.add(terrain.object, buildBase(), heli, cable, plumb, marker, reticle, winchRing);

  const units = new Map<number, THREE.Group>();
  const pickups = new Map<number, THREE.Group>();
  const shots = new Map<number, { mesh: THREE.Mesh; ttl: number }>();
  let wrecks: THREE.Object3D[] = [];
  let puffs: Puff[] = [];
  const sphere = new THREE.IcosahedronGeometry(1, 1);
  const focus = new THREE.Vector3(BASE.x, 0, BASE.z);
  let clock = 0;

  const puff = (
    x: number,
    y: number,
    z: number,
    colour: string,
    size: number,
    life: number,
    rise = 0,
  ) => {
    const m = new THREE.Mesh(
      sphere,
      new THREE.MeshBasicMaterial({ color: colour, transparent: true }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    puffs.push({ mesh: m, age: 0, life, size, rise });
  };

  const drop = (object: THREE.Object3D) => scene.remove(object);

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
      drop(object);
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
      const [colour, width, long] = SHOT_LOOK[shot.kind];
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(width, width, long),
        new THREE.MeshBasicMaterial({ color: colour }),
      );
      scene.add(m);
      entry = { mesh: m, ttl: shot.ttl };
      shots.set(shot.id, entry);
    }
    const travelled = 1 - shot.ttl / entry.ttl;
    // Player fire dives to the ground; enemy fire climbs to the aircraft.
    const near = Math.hypot(shot.pos.x - state.heli.pos.x, shot.pos.z - state.heli.pos.z);
    const { altitude } = state.heli;
    const y =
      shot.side === "player"
        ? altitude - 1 - Math.min(1, travelled * 2) * (altitude - 2.5)
        : 2 + (altitude - 2) * Math.max(0, 1 - near / 30);
    entry.mesh.position.set(shot.pos.x, y, shot.pos.z);
    entry.mesh.rotation.y = Math.atan2(shot.vel.x, shot.vel.z);
    if (
      (shot.kind === "missile" || shot.kind === "sam" || shot.kind === "rocket") &&
      Math.random() < 0.7
    ) {
      puff(shot.pos.x, y, shot.pos.z, "#cfcfc4", 0.7, 0.45, 1);
    }
  };

  let timed = 0;
  let frames = 0;
  let reduced = false;
  /** Slow machines lose tree shadows and fine resolution, which costs the most to draw. */
  const watchSpeed = (dt: number) => {
    if (reduced || dt <= 0) return;
    timed += dt;
    frames += 1;
    if (timed < 3 || frames < 10) return;
    if (timed / frames > 1 / 30) {
      reduced = true;
      terrain.object.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.castShadow = false;
      });
      renderer.setPixelRatio(1);
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      canvas.dataset.detail = "reduced";
    }
    timed = 0;
    frames = 0;
  };

  return {
    effects: (state) => {
      for (const event of state.events) {
        if (event.type === "explosion") {
          const { x, z } = event.pos;
          const s = event.size;
          for (let i = 0; i < 9; i++) {
            const colour = ["#ffd75e", "#ff8a24", "#d9481c", "#4c443a"][i % 4] as string;
            const jitter = () => (Math.random() - 0.5) * s * 1.4;
            puff(
              x + jitter(),
              1 + Math.random() * s,
              z + jitter(),
              colour,
              s * (0.4 + Math.random() * 0.5),
              0.5 + Math.random() * 0.6,
              3,
            );
          }
        } else if (event.type === "hit") {
          const atHeli = event.pos === state.heli.pos;
          puff(event.pos.x, atHeli ? state.heli.altitude : 1.5, event.pos.z, "#ffe08a", 1.1, 0.2);
        }
      }
    },
    reset: () => {
      for (const held of [units, pickups]) {
        for (const object of held.values()) drop(object);
        held.clear();
      }
      for (const { mesh: m } of shots.values()) drop(m);
      shots.clear();
      for (const object of [...wrecks, ...puffs.map((p) => p.mesh)]) drop(object);
      wrecks = [];
      puffs = [];
      focus.set(BASE.x, 0, BASE.z);
    },
    resize: () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      renderer.setSize(w, h, false);
      // Keep the same height in view, widening on narrow screens.
      const half = Math.max(VIEW_HALF_HEIGHT, (VIEW_HALF_HEIGHT * 1.3 * h) / w);
      Object.assign(camera, {
        left: (-half * w) / h,
        right: (half * w) / h,
        top: half,
        bottom: -half,
      });
      camera.updateProjectionMatrix();
    },
    render: (state, dt) => {
      clock += dt;
      watchSpeed(dt);
      terrain.animate(dt);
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
        object.position.set(unit.pos.x, 0, unit.pos.z);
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
        object?.position.set(pickup.pos.x, 0, pickup.pos.z);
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

      puffs = puffs.filter((p) => {
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1) {
          drop(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          return false;
        }
        p.mesh.scale.setScalar(p.size * (0.4 + t));
        p.mesh.position.y += p.rise * dt;
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t * t;
        return true;
      });

      const { pos, heading, vel, winch, altitude } = state.heli;
      const down = state.status === "crashed" || state.status === "lost";
      heli.visible = !down;
      heli.position.set(pos.x, altitude + Math.sin(clock * 2.2) * 0.25, pos.z);
      // A line to the ground shows where the aircraft is and how high.
      plumb.visible = marker.visible = !down;
      plumb.geometry.setFromPoints([
        new THREE.Vector3(pos.x, altitude - 1, pos.z),
        new THREE.Vector3(pos.x, 0.4, pos.z),
      ]);
      marker.position.set(pos.x, 0.5, pos.z);
      const ahead = forward(heading);
      // Lean into the direction of travel.
      const pitch = (vel.x * ahead.x + vel.z * ahead.z) * 0.007;
      const roll = (vel.x * ahead.z - vel.z * ahead.x) * 0.008;
      heli.rotation.set(pitch, heading, -roll, "YXZ");
      const rotor = heli.getObjectByName("rotor");
      if (rotor) rotor.rotation.y += dt * 27;
      const tail = heli.getObjectByName("tail");
      if (tail) tail.rotation.x += dt * 40;

      const target = down ? undefined : (lockOn(state, "cannon") ?? lockOn(state, "missile"));
      reticle.visible = target !== undefined;
      if (target) {
        reticle.position.set(target.pos.x, 0.5, target.pos.z);
        reticle.scale.setScalar(UNITS[target.kind].radius + 1.2 + Math.sin(clock * 9) * 0.25);
      }
      const lifting = winch && state.pickups.find((p) => p.id === winch.pickupId);
      cable.visible = winchRing.visible = Boolean(lifting);
      if (lifting && winch) {
        cable.geometry.setFromPoints([
          new THREE.Vector3(pos.x, altitude - 1, pos.z),
          new THREE.Vector3(lifting.pos.x, 1.5, lifting.pos.z),
        ]);
        winchRing.position.set(lifting.pos.x, 0.5, lifting.pos.z);
        winchRing.scale.setScalar(1 + 4 * (1 - winch.progress));
      }

      const lift = (altitude - ALTITUDE.start) * 0.6;
      const lead = new THREE.Vector3(pos.x + vel.x * 0.5, lift, pos.z + vel.z * 0.5);
      focus.lerp(lead, Math.min(1, dt * 4));
      camera.position.copy(focus).add(CAMERA_OFFSET);
      camera.lookAt(focus);
      sun.position.set(focus.x - 30, 110, focus.z + 55);
      sun.target.position.copy(focus);
      renderer.render(scene, camera);
    },
  };
};
