import * as THREE from "three";
import type { PickupKind, UnitKind } from "../sim/types.ts";

const materials = new Map<string, THREE.MeshLambertMaterial>();
const paint = (colour: string): THREE.MeshLambertMaterial => {
  const found = materials.get(colour);
  if (found) return found;
  const made = new THREE.MeshLambertMaterial({ color: colour, name: colour });
  materials.set(colour, made);
  return made;
};

const isShared = (material: THREE.Material): boolean =>
  material instanceof THREE.MeshLambertMaterial && materials.get(material.name) === material;

/** Frees the graphics memory a model holds, keeping the shared paints for other models. */
export const release = (object: THREE.Object3D): void =>
  object.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.geometry.dispose();
    const used: THREE.Material[] = Array.isArray(part.material) ? part.material : [part.material];
    for (const material of used) if (!isShared(material)) material.dispose();
  });

type Place = readonly [number, number, number];

export const mesh = (
  geometry: THREE.BufferGeometry,
  colour: string,
  [x, y, z]: Place,
): THREE.Mesh => {
  const m = new THREE.Mesh(geometry, paint(colour));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};
export const box = (size: Place, colour: string, at: Place) =>
  mesh(new THREE.BoxGeometry(...size), colour, at);
export const tube = (radius: number, height: number, colour: string, at: Place, sides = 8) =>
  mesh(new THREE.CylinderGeometry(radius, radius, height, sides), colour, at);
export const group = (...parts: THREE.Object3D[]): THREE.Group => {
  const g = new THREE.Group();
  if (parts.length > 0) g.add(...parts);
  return g;
};
const named = <T extends THREE.Object3D>(name: string, object: T): T => {
  object.name = name;
  return object;
};

const ball = (radius: number, colour: string, at: Place, stretch: Place = [1, 1, 1]) => {
  const m = mesh(new THREE.SphereGeometry(radius, 16, 12), colour, at);
  m.scale.set(...stretch);
  return m;
};
/** A tapered tube lying along z, narrowing towards -z. */
const boom = (front: number, back: number, length: number, colour: string, at: Place) => {
  const m = mesh(new THREE.CylinderGeometry(front, back, length, 12), colour, at);
  m.rotation.x = Math.PI / 2;
  return m;
};
/** The faint circle that turning blades appear to sweep. */
const sweep = (radius: number): THREE.Mesh =>
  new THREE.Mesh(
    new THREE.CircleGeometry(radius, 36),
    new THREE.MeshBasicMaterial({
      color: "#15180f",
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

/** The player's aircraft, a generic two-seat attack helicopter with its nose towards +z. */
export const helicopter = (): THREE.Group => {
  const body = "#656c4c";
  const panel = "#555c40";
  const dark = "#2c3026";
  const glass = "#233a46";
  const disc = sweep(5.2);
  disc.rotation.x = Math.PI / 2;
  const rotor = named(
    "rotor",
    group(
      disc,
      box([10.4, 0.05, 0.3], dark, [0, 0, 0]),
      box([0.3, 0.05, 10.4], dark, [0, 0, 0]),
      tube(0.3, 0.3, dark, [0, 0, 0]),
    ),
  );
  rotor.position.y = 1.85;
  const fan = sweep(1.15);
  fan.rotation.y = Math.PI / 2;
  const tail = named(
    "tail",
    group(fan, box([0.06, 2.2, 0.18], dark, [0, 0, 0]), box([0.06, 0.18, 2.2], dark, [0, 0, 0])),
  );
  tail.position.set(0.38, 0.9, -6.1);
  const sides = [-1, 1] as const;
  const stores = sides.flatMap((side) => [
    boom(0.34, 0.34, 1.7, dark, [side * 2.05, -0.55, 0.3]),
    ...[-0.14, 0.14].map((x) => boom(0.09, 0.09, 1.8, "#a9aa9c", [side * 2.7 + x, -0.5, 0.35])),
    boom(0.38, 0.42, 2.3, panel, [side * 0.78, 0.72, -0.5]),
    boom(0.22, 0.22, 0.2, "#15160f", [side * 0.78, 0.72, -1.72]),
  ]);
  const skids = sides.flatMap((side) => [
    boom(0.09, 0.09, 4.2, dark, [side * 1.15, -1.55, 0.4]),
    box([0.1, 0.85, 0.12], dark, [side * 0.95, -1.15, 1.5]),
    box([0.1, 0.85, 0.12], dark, [side * 0.95, -1.15, -0.6]),
  ]);
  return group(
    ball(1, body, [0, 0, 0.7], [0.78, 0.98, 2.9]),
    // Two cockpits, one stepped above the other.
    ball(0.62, glass, [0, 0.55, 2.35], [0.82, 0.8, 1.25]),
    ball(0.66, glass, [0, 0.86, 1.15], [0.86, 0.85, 1.25]),
    ball(0.34, dark, [0, -0.5, 3.35]),
    tube(0.22, 0.3, dark, [0, -0.95, 2.4]),
    boom(0.08, 0.08, 1.6, "#15160f", [0, -1.05, 3.1]),
    box([1.15, 0.6, 2.3], panel, [0, 0.85, -0.5]),
    boom(0.52, 0.2, 4.9, body, [0, 0.28, -3.9]),
    box([0.14, 2, 0.85], body, [0, 1.05, -6.05]),
    box([2.5, 0.1, 0.65], panel, [0, 0.28, -5.1]),
    box([5.7, 0.14, 0.95], panel, [0, -0.28, 0.2]),
    tube(0.17, 0.75, dark, [0, 1.45, 0]),
    ...stores,
    ...skids,
    rotor,
    tail,
  );
};

const capsule = (radius: number, length: number, colour: string, at: Place) =>
  mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), colour, at);

const person = (shirt: string): THREE.Group =>
  group(
    ...[-0.17, 0.17].map((x) => capsule(0.13, 0.72, "#33312a", [x, 0.5, 0])),
    capsule(0.3, 0.5, shirt, [0, 1.4, 0]),
    ...[-0.4, 0.4].map((x) => capsule(0.09, 0.65, shirt, [x, 1.38, 0])),
    ball(0.23, "#8a5a3c", [0, 2.12, 0]),
    ball(0.25, "#3a3a2c", [0, 2.22, 0], [1, 0.6, 1]),
  );

/** Weapons that turn are in a child named "turret". */
const UNIT_MODELS: Readonly<Record<UnitKind, () => THREE.Group>> = {
  rifleman: () => {
    const figure = person("#4f4a32");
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
        mesh(new THREE.ConeGeometry(0.28, 0.7, 8), "#8d8a7e", [0, 2.05, 0]),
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
    const roof = mesh(new THREE.ConeGeometry(6.4, 2.2, 4), "#6c6f68", [0, 5.9, 0]);
    roof.rotation.y = Math.PI / 4;
    const windows = [-2.6, 0, 2.6].map((x) => box([1.2, 1.2, 0.2], "#1f2a30", [x, 2.8, -4.05]));
    return group(
      box([9, 4.8, 8], "#a89a74", [0, 2.4, 0]),
      roof,
      ...windows,
      tube(0.12, 5, "#333333", [4.6, 7.2, -3.6]),
      box([2.4, 1.4, 0.1], "#7a2a26", [5.8, 9, -3.6]),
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
      ].map(([x, z]) => tube(0.7, 1.7, "#8a7a32", [x as number, 0.85, z as number], 10)),
    );
  }
  return kind === "ammo" ? crate("#4a5334", "#d8d6c4") : crate("#4a5a68", "#d8d6c4");
};

export const wreck = (radius: number): THREE.Group => {
  const scorch = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.3, 24),
    new THREE.MeshLambertMaterial({
      color: "#1c1812",
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.y = 0.2;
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
