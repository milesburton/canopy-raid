import * as THREE from "three";
import type { PickupKind, UnitKind } from "../sim/types.ts";

const materials = new Map<string, THREE.MeshLambertMaterial>();
const paint = (colour: string): THREE.MeshLambertMaterial => {
  const found = materials.get(colour);
  if (found) return found;
  const made = new THREE.MeshLambertMaterial({ color: colour, flatShading: true });
  materials.set(colour, made);
  return made;
};

type Place = readonly [number, number, number];

const mesh = (geometry: THREE.BufferGeometry, colour: string, [x, y, z]: Place): THREE.Mesh => {
  const m = new THREE.Mesh(geometry, paint(colour));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
const box = (size: Place, colour: string, at: Place) =>
  mesh(new THREE.BoxGeometry(...size), colour, at);
const tube = (radius: number, height: number, colour: string, at: Place, sides = 8) =>
  mesh(new THREE.CylinderGeometry(radius, radius, height, sides), colour, at);
const group = (...parts: THREE.Object3D[]): THREE.Group => {
  const g = new THREE.Group();
  if (parts.length > 0) g.add(...parts);
  return g;
};
const named = <T extends THREE.Object3D>(name: string, object: T): T => {
  object.name = name;
  return object;
};

/** The player's aircraft, nose towards +z. */
export const helicopter = (): THREE.Group => {
  const body = "#9aa35c";
  const dark = "#3a4130";
  const nose = mesh(new THREE.ConeGeometry(0.85, 1.8, 6), body, [0, -0.1, 3]);
  nose.rotation.x = Math.PI / 2;
  const rotor = named(
    "rotor",
    group(box([9.5, 0.08, 0.45], dark, [0, 0, 0]), box([0.45, 0.08, 9.5], dark, [0, 0, 0])),
  );
  rotor.position.y = 1.65;
  const tail = named(
    "tail",
    group(box([0.08, 2.2, 0.25], dark, [0, 0, 0]), box([0.08, 0.25, 2.2], dark, [0, 0, 0])),
  );
  tail.position.set(0.35, 0.5, -5.2);
  const guns = [-1, 1].flatMap((side) => [
    tube(0.34, 1.7, dark, [side * 2, -0.45, 0.4]),
    tube(0.16, 1.9, "#b9b9a8", [side * 1.35, -0.5, 0.5]),
  ]);
  for (const pod of guns) pod.rotation.x = Math.PI / 2;
  const skids = [-1, 1].flatMap((side) => [
    box([0.18, 0.18, 4], dark, [side * 1.1, -1.5, 0.3]),
    box([0.12, 0.9, 0.12], dark, [side * 0.95, -1.05, 1.2]),
    box([0.12, 0.9, 0.12], dark, [side * 0.95, -1.05, -0.6]),
  ]);
  return group(
    box([1.7, 1.5, 4.2], body, [0, 0, 0]),
    nose,
    box([1.15, 0.7, 1.5], "#8fd0e0", [0, 0.75, 1.5]),
    box([0.55, 0.55, 3.8], body, [0, 0.25, -3.7]),
    box([0.18, 1.6, 0.9], body, [0, 1, -5.3]),
    box([2.4, 0.14, 0.6], body, [0, 0.3, -4.6]),
    box([5, 0.16, 0.9], body, [0, -0.2, 0.2]),
    tube(0.18, 0.8, dark, [0, 1.25, 0]),
    ...guns,
    ...skids,
    rotor,
    tail,
  );
};

const person = (shirt: string): THREE.Group =>
  group(
    box([0.55, 0.9, 0.35], "#33312a", [0, 0.45, 0]),
    box([0.75, 0.9, 0.45], shirt, [0, 1.35, 0]),
    mesh(new THREE.IcosahedronGeometry(0.34, 0), "#8a5a3c", [0, 2.1, 0]),
  );

/** Weapons that turn are in a child named "turret". */
const UNIT_MODELS: Readonly<Record<UnitKind, () => THREE.Group>> = {
  rifleman: () => {
    const figure = person("#7a2f24");
    figure.add(box([0.12, 0.12, 1.3], "#111111", [0.35, 1.4, 0.5]));
    const turret = named("turret", group(figure));
    turret.scale.setScalar(1.25);
    return group(turret);
  },
  flak: () => {
    const turret = named(
      "turret",
      group(
        box([1.8, 0.9, 1.6], "#565a50", [0, 0, 0]),
        box([0.25, 0.25, 3.2], "#202020", [-0.45, 0.25, 1.8]),
        box([0.25, 0.25, 3.2], "#202020", [0.45, 0.25, 1.8]),
      ),
    );
    turret.position.y = 1.7;
    const sandbags = mesh(new THREE.TorusGeometry(2.6, 0.55, 5, 12), "#a08a5c", [0, 0.4, 0]);
    sandbags.rotation.x = Math.PI / 2;
    return group(tube(0.9, 1.2, "#3d4038", [0, 0.7, 0]), turret, sandbags);
  },
  sam: () => {
    const rail = (x: number) => {
      const missile = group(
        tube(0.28, 3.4, "#d8d8d0", [0, 0, 0]),
        mesh(new THREE.ConeGeometry(0.28, 0.7, 8), "#c0392b", [0, 2.05, 0]),
      );
      missile.rotation.x = Math.PI / 3;
      missile.position.set(x, 0.5, 0);
      return missile;
    };
    const turret = named(
      "turret",
      group(box([2.8, 0.5, 1.4], "#4a5240", [0, 0, 0]), rail(-0.8), rail(0.8)),
    );
    turret.position.y = 1.9;
    return group(box([3.6, 1.2, 3.6], "#3b4232", [0, 0.6, 0]), turret);
  },
  truck: () => {
    const turret = named(
      "turret",
      group(box([1, 0.7, 1], "#30342a", [0, 0, 0]), box([0.2, 0.2, 2.2], "#151515", [0, 0.1, 1.3])),
    );
    turret.position.set(0, 2.6, -0.6);
    const wheels = [-1.4, 1.4].flatMap((x) =>
      [-1.7, 1.6].map((z) => {
        const wheel = tube(0.65, 0.5, "#17170f", [x, 0.65, z]);
        wheel.rotation.z = Math.PI / 2;
        return wheel;
      }),
    );
    return group(
      box([2.6, 1.2, 5], "#66603c", [0, 1.4, 0]),
      box([2.4, 1.2, 1.6], "#7a7348", [0, 2.5, 1.5]),
      turret,
      ...wheels,
    );
  },
  radar: () => {
    const bowl = mesh(
      new THREE.SphereGeometry(3.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3),
      "#d5d9d6",
      [0, 0, 0],
    );
    bowl.rotation.x = -Math.PI / 2;
    bowl.position.z = 2.4;
    (bowl.material as THREE.Material).side = THREE.DoubleSide;
    const dish = named("dish", group(bowl, box([0.2, 0.2, 2.6], "#555555", [0, 0, 0.8])));
    dish.position.y = 6;
    return group(
      box([5, 1.6, 5], "#6b6f66", [0, 0.8, 0]),
      tube(0.5, 4.4, "#50544c", [0, 3.8, 0]),
      dish,
    );
  },
  command: () => {
    const roof = mesh(new THREE.ConeGeometry(6.4, 2.8, 4), "#7c3a2a", [0, 6.2, 0]);
    roof.rotation.y = Math.PI / 4;
    const windows = [-2.6, 0, 2.6].map((x) => box([1.2, 1.2, 0.2], "#ffd36b", [x, 2.8, -4.05]));
    return group(
      box([9, 4.8, 8], "#a89a74", [0, 2.4, 0]),
      roof,
      ...windows,
      tube(0.12, 5, "#333333", [4.6, 7.2, -3.6]),
      box([2.4, 1.4, 0.1], "#b3202a", [5.8, 9, -3.6]),
    );
  },
  cage: () => {
    const bars: THREE.Object3D[] = [];
    for (let i = -3; i <= 3; i++) {
      for (const [x, z] of [
        [i, -3],
        [i, 3],
        [-3, i],
        [3, i],
      ] as const) {
        bars.push(box([0.18, 3.2, 0.18], "#2b2b2b", [x, 1.6, z]));
      }
    }
    const people = [
      [-1.2, -1],
      [1.3, -0.6],
      [-0.4, 1.4],
      [1.4, 1.5],
    ].map(([x, z]) => {
      const p = person("#e8912c");
      p.position.set(x as number, 0, z as number);
      return p;
    });
    return group(...bars, ...people, box([6.4, 0.2, 0.3], "#2b2b2b", [0, 3.3, -3]));
  },
  hut: () => {
    const roof = mesh(new THREE.ConeGeometry(3.6, 2.2, 4), "#8c7038", [0, 3.4, 0]);
    roof.rotation.y = Math.PI / 4;
    return group(box([4, 2.4, 4], "#73543a", [0, 1.2, 0]), roof);
  },
};

export const unitModel = (kind: UnitKind): THREE.Group => UNIT_MODELS[kind]();

const crate = (colour: string, mark: string): THREE.Group =>
  group(
    box([2.2, 1.5, 2.2], colour, [0, 0.75, 0]),
    box([1.5, 0.1, 0.45], mark, [0, 1.55, 0]),
    box([0.45, 0.1, 1.5], mark, [0, 1.55, 0]),
  );

export const pickupModel = (kind: PickupKind): THREE.Group => {
  if (kind === "captive") {
    const p = person("#e8912c");
    p.add(named("arm", box([0.2, 1, 0.2], "#e8912c", [0.6, 2.1, 0])));
    p.scale.setScalar(1.3);
    return group(p);
  }
  if (kind === "fuel") {
    return group(
      ...[
        [-0.8, -0.5],
        [0.8, -0.3],
        [0, 0.8],
      ].map(([x, z]) => tube(0.7, 1.7, "#d9b21f", [x as number, 0.85, z as number], 10)),
    );
  }
  return kind === "ammo" ? crate("#3f5f2e", "#f2f2e6") : crate("#2f5f9e", "#bfe3ff");
};

export const basePad = (): THREE.Group => {
  const ring = mesh(new THREE.RingGeometry(7.5, 8.6, 32), "#f2f2e6", [0, 0.3, 0]);
  ring.rotation.x = -Math.PI / 2;
  const tent = mesh(new THREE.ConeGeometry(4, 3, 4), "#6f7f52", [-13, 1.5, 4]);
  tent.rotation.y = Math.PI / 4;
  return group(
    tube(8.8, 0.2, "#55584f", [0, 0.1, 0], 32),
    ring,
    box([1, 0.1, 6], "#f2f2e6", [-2, 0.3, 0]),
    box([1, 0.1, 6], "#f2f2e6", [2, 0.3, 0]),
    box([4, 0.1, 1], "#f2f2e6", [0, 0.3, 0]),
    tent,
    box([3, 1.6, 2], "#4f5b38", [-10, 0.8, -8]),
  );
};

export const wreck = (radius: number): THREE.Group => {
  const scorch = tube(radius * 1.2, 0.1, "#1c1a14", [0, 0.2, 0], 10);
  const rubble = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    const piece = box([radius * 0.5, radius * 0.25, radius * 0.35], "#34302a", [
      Math.sin(a) * radius * 0.6,
      0.4,
      Math.cos(a) * radius * 0.6,
    ]);
    piece.rotation.y = a * 2.3;
    return piece;
  });
  return group(scorch, ...rubble);
};
