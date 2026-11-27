import * as THREE from "three";
import { BASE_TURN, STRUCTURES, type Structure, type StructureKind, toWorld } from "../sim/base.ts";
import { BASE } from "../sim/mission.ts";
import { box, group, helicopter, mesh, tube } from "./models.ts";

const TAN = "#b3a078";
const CANVAS = "#8d8560";
const OLIVE = "#5a6240";
const STEEL = "#6d726a";
const DARK = "#252820";

const wheel = (x: number, z: number): THREE.Mesh => {
  const w = tube(0.65, 0.5, DARK, [x, 0.65, z], 10);
  w.rotation.z = Math.PI / 2;
  return w;
};

/** A half cylinder lying along z: hangars and fuel bladders. */
const arch = (radius: number, length: number, colour: string, squash: number): THREE.Mesh => {
  const shell = mesh(
    new THREE.CylinderGeometry(radius, radius, length, 18, 1, false, -Math.PI / 2, Math.PI),
    colour,
    [0, 0, 0],
  );
  shell.rotation.x = -Math.PI / 2;
  // After the turn, the geometry's z axis points up.
  shell.scale.z = squash;
  return shell;
};

const ridgeTent = (width: number, length: number, height: number, colour: string): THREE.Group => {
  const shape = new THREE.Shape([
    new THREE.Vector2(-width / 2, 0),
    new THREE.Vector2(-width / 2, height * 0.45),
    new THREE.Vector2(0, height),
    new THREE.Vector2(width / 2, height * 0.45),
    new THREE.Vector2(width / 2, 0),
  ]);
  const body = mesh(
    new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }),
    colour,
    [0, 0, -length / 2],
  );
  return group(body, box([1.2, 1.5, 0.1], DARK, [0, 0.75, length / 2 + 0.05]));
};

const MODELS: Readonly<Record<StructureKind, () => THREE.Group>> = {
  // Earth-filled wire baskets.
  barrier: () =>
    group(box([2.3, 1.8, 1.3], TAN, [0, 0.9, 0]), box([2.1, 0.25, 1.1], "#8f7a52", [0, 1.9, 0])),
  tower: () => {
    const legs = [-1.2, 1.2].flatMap((x) =>
      [-1.2, 1.2].map((z) => box([0.25, 4.6, 0.25], "#6b5438", [x, 2.3, z])),
    );
    return group(
      ...legs,
      box([3.2, 0.25, 3.2], "#6b5438", [0, 4.6, 0]),
      box([3.2, 1, 3.2], TAN, [0, 5.2, 0]),
      box([3.8, 0.2, 3.8], OLIVE, [0, 6.9, 0]),
      ...[-1.5, 1.5].flatMap((x) =>
        [-1.5, 1.5].map((z) => box([0.15, 1.3, 0.15], DARK, [x, 6.2, z])),
      ),
    );
  },
  hangar: () =>
    group(
      arch(5.4, 11, STEEL, 0.95),
      box([6.6, 3.6, 0.2], "#1b1d18", [0, 1.8, 5.52]),
      ...[-3.6, 0, 3.6].map((z) => {
        const rib = arch(5.5, 0.3, "#585d55", 0.95);
        rib.position.z = z;
        return rib;
      }),
    ),
  parked: () => {
    const aircraft = helicopter();
    aircraft.position.y = 1.65;
    const apron = box([11, 0.12, 12], "#8d8c85", [0, 0.1, 0]);
    apron.castShadow = false;
    return group(apron, aircraft);
  },
  tent: () => ridgeTent(4.6, 5.6, 3, CANVAS),
  command: () =>
    group(
      ridgeTent(6, 7, 3.6, OLIVE),
      box([2, 1.2, 1.4], STEEL, [-4.2, 0.6, 1]),
      box([0.12, 2.5, 0.12], DARK, [2.6, 3.6, 2.6]),
    ),
  mast: () => {
    const dishes = [7, 8.6].map((y) => {
      const d = tube(0.6, 0.15, "#d8d8d0", [0, y, 0.35], 12);
      d.rotation.x = Math.PI / 2;
      return d;
    });
    return group(
      tube(0.14, 11, STEEL, [0, 5.5, 0], 6),
      box([2.4, 0.1, 0.1], STEEL, [0, 10, 0]),
      box([0.1, 0.1, 1.8], STEEL, [0, 10.6, 0]),
      ...dishes,
    );
  },
  container: () => {
    const ribs = [-2.2, -1.1, 0, 1.1, 2.2].map((x) =>
      box([0.2, 2.35, 2.55], "#4c5a3a", [x, 1.25, 0]),
    );
    return group(box([6, 2.5, 2.4], OLIVE, [0, 1.25, 0]), ...ribs);
  },
  bladder: () => {
    const tank = arch(2.2, 4.6, "#34382c", 0.5);
    tank.rotation.z = Math.PI / 2;
    return group(
      tank,
      box([6.2, 0.5, 0.5], TAN, [0, 0.25, 2.3]),
      box([0.18, 0.18, 2.4], DARK, [-3, 0.2, 0.8]),
    );
  },
  truck: () =>
    group(
      box([2.6, 0.7, 5.4], DARK, [0, 1, 0]),
      box([2.5, 1.7, 1.8], OLIVE, [0, 2, 1.7]),
      box([2.3, 0.7, 0.1], "#7fb2c4", [0, 2.45, 2.65]),
      ridgeTent(2.6, 3.2, 1.8, CANVAS).translateY(1.35).translateZ(-1),
      ...[-1.35, 1.35].flatMap((x) => [wheel(x, -1.8), wheel(x, -0.4), wheel(x, 1.8)]),
    ),
  windsock: () => {
    const sock = mesh(new THREE.ConeGeometry(0.6, 2.6, 10, 1, true), "#e8641e", [0, 4.7, 1.3]);
    sock.rotation.x = Math.PI / 2;
    (sock.material as THREE.Material).side = THREE.DoubleSide;
    return group(tube(0.1, 5, "#d8d8d0", [0, 2.5, 0], 6), sock);
  },
  light: () =>
    group(
      tube(0.14, 6, STEEL, [0, 3, 0], 6),
      box([1.2, 0.5, 0.35], DARK, [0, 6.1, 0]),
      box([0.9, 0.3, 0.1], "#fff3c4", [0, 6.1, 0.22]),
    ),
};

/** Concrete pad with painted markings and edge lights. */
const landingPad = (): THREE.Group => {
  const flat = (geometry: THREE.BufferGeometry, colour: string, y: number) => {
    const m = mesh(geometry, colour, [0, y, 0]);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    return m;
  };
  const lamps = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return box([0.45, 0.35, 0.45], "#7dff9a", [Math.sin(a) * 9.4, 0.35, Math.cos(a) * 9.4]);
  });
  return group(
    box([20.5, 0.2, 20.5], "#9b998f", [0, 0.1, 0]),
    flat(new THREE.CircleGeometry(8.8, 40), "#5c5e58", 0.22),
    flat(new THREE.RingGeometry(7.4, 8.1, 40), "#f2f2e6", 0.24),
    box([1, 0.08, 6], "#f2f2e6", [-2, 0.25, 0]),
    box([1, 0.08, 6], "#f2f2e6", [2, 0.25, 0]),
    box([4, 0.08, 1], "#f2f2e6", [0, 0.25, 0]),
    ...lamps,
  );
};

const place = (s: Structure): THREE.Group => {
  const model = MODELS[s.kind]();
  const at = toWorld(s.x, s.z);
  model.position.set(at.x, 0, at.z);
  model.rotation.y = BASE_TURN + s.turn;
  return model;
};

export const buildBase = (): THREE.Group => {
  const pad = landingPad();
  pad.position.set(BASE.x, 0, BASE.z);
  pad.rotation.y = BASE_TURN;
  return group(pad, ...STRUCTURES.map(place));
};
