import * as THREE from "three";
import { type FlyerKind, trafficAt } from "../sim/traffic.ts";
import { box, group, mesh, tube } from "./models.ts";

/** Other aircraft, nose towards +z. All are generic designs. */
const GREY = "#8b9298";
const PALE = "#b7bcbe";
const DARK = "#2b2f33";

type Outline = readonly (readonly [number, number])[];

/** A flat wing or tail surface from its outline on one side, mirrored to the other. */
const surface = (
  half: Outline,
  colour: string,
  y: number,
  thickness: number,
): readonly THREE.Mesh[] =>
  [-1, 1].map((side) => {
    const shape = new THREE.Shape(half.map(([x, z]) => new THREE.Vector2(x * side, z)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geometry.rotateX(Math.PI / 2);
    return mesh(geometry, colour, [0, y, 0]);
  });

/** A body of revolution along z from pairs of (distance along, radius). */
const fuselage = (profile: Outline, colour: string, sides = 14): THREE.Mesh => {
  const geometry = new THREE.LatheGeometry(
    profile.map(([z, r]) => new THREE.Vector2(r, z)),
    sides,
  );
  geometry.rotateX(Math.PI / 2);
  return mesh(geometry, colour, [0, 0, 0]);
};

const fin = (outline: Outline, colour: string, x: number): THREE.Mesh => {
  // Outline points are (distance along, height).
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: false });
  geometry.rotateY(-Math.PI / 2);
  return mesh(geometry, colour, [x + 0.09, 0, 0]);
};

const spinner = (name: string, radius: number, at: readonly [number, number, number]) => {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({
      color: "#20242a",
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const blades = group(
    box([radius * 2, 0.16, 0.04], DARK, [0, 0, 0]),
    box([0.16, radius * 2, 0.04], DARK, [0, 0, 0]),
  );
  const prop = group(disc, blades);
  prop.name = name;
  prop.position.set(...at);
  return prop;
};

/** A four-engined, high-winged cargo aircraft. */
const transport = (): THREE.Group => {
  const engines = [-9, -4.6, 4.6, 9].flatMap((x) => {
    const pod = fuselage(
      [
        [-1.8, 0.05],
        [-1, 0.5],
        [1.5, 0.62],
        [2, 0.25],
      ],
      GREY,
      10,
    );
    pod.position.set(x, 1.5, 1.4);
    return [pod, spinner("prop", 1.7, [x, 1.5, 3.55])];
  });
  return group(
    fuselage(
      [
        [-13, 0.05],
        [-11, 0.55],
        [-6, 1.6],
        [-2, 2],
        [7, 2],
        [10, 1.5],
        [11.6, 0.05],
      ],
      GREY,
    ),
    box([1.7, 0.7, 0.9], DARK, [0, 1.25, 9.3]),
    ...surface(
      [
        [0, 2.6],
        [17, 1],
        [17, -0.6],
        [0, -1.4],
      ],
      GREY,
      2.1,
      0.35,
    ),
    ...surface(
      [
        [0, -9.4],
        [6.4, -11.6],
        [6.4, -12.8],
        [0, -12.4],
      ],
      GREY,
      1,
      0.22,
    ),
    fin(
      [
        [-7.6, 1],
        [-11.4, 7],
        [-13.2, 7],
        [-12.8, 0.6],
      ],
      GREY,
      0,
    ),
    ...engines,
  );
};

/** A single-engined fast jet. */
const jet = (): THREE.Group => {
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 3, 10),
    new THREE.MeshBasicMaterial({
      color: "#ffb36b",
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -7.6;
  const canopy = mesh(new THREE.SphereGeometry(0.55, 10, 8), "#1c2c38", [0, 0.62, 2.4]);
  canopy.scale.set(0.85, 0.8, 2.6);
  return group(
    fuselage(
      [
        [-6.2, 0.45],
        [-4.5, 0.85],
        [0, 0.95],
        [4, 0.7],
        [7.4, 0.04],
      ],
      GREY,
    ),
    canopy,
    ...surface(
      [
        [0.6, 2],
        [5, -2.2],
        [5, -3.4],
        [0.6, -3],
      ],
      GREY,
      0,
      0.18,
    ),
    ...surface(
      [
        [0.6, -3.8],
        [2.8, -5.8],
        [2.8, -6.6],
        [0.6, -6],
      ],
      GREY,
      0,
      0.14,
    ),
    fin(
      [
        [-2.4, 0.7],
        [-5.2, 3.5],
        [-6.5, 3.5],
        [-6, 0.6],
      ],
      GREY,
      0,
    ),
    flame,
  );
};

/** A long-winged surveillance drone with a V tail and a pusher propeller. */
const uav = (): THREE.Group => {
  const tails = [-1, 1].map((side) => {
    const blade = box([0.12, 2.4, 0.8], PALE, [side * 0.85, 1.05, -4]);
    blade.rotation.z = -side * 0.75;
    return blade;
  });
  return group(
    fuselage(
      [
        [-4.6, 0.12],
        [-3, 0.42],
        [1.6, 0.45],
        [3, 0.7],
        [4.1, 0.5],
        [4.6, 0.04],
      ],
      PALE,
      12,
    ),
    ...surface(
      [
        [0, 0.7],
        [9.5, 0],
        [9.5, -0.5],
        [0, -0.6],
      ],
      PALE,
      0.1,
      0.12,
    ),
    ...tails,
    mesh(new THREE.SphereGeometry(0.38, 12, 8), DARK, [0, -0.55, 3]),
    spinner("prop", 1.1, [0, 0, -4.75]),
  );
};

/** A small four-rotor drone. */
const quad = (): THREE.Group => {
  const arms = [-1, 1].flatMap((x) =>
    [-1, 1].flatMap((z) => {
      const rotor = spinner("lift", 0.75, [x * 1.25, 0.28, z * 1.25]);
      rotor.rotation.x = Math.PI / 2;
      return [rotor, tube(0.18, 0.3, DARK, [x * 1.25, 0.08, z * 1.25])];
    }),
  );
  const struts = [Math.PI / 4, -Math.PI / 4].map((turn) => {
    const strut = box([0.18, 0.14, 3.6], DARK, [0, 0, 0]);
    strut.rotation.y = turn;
    return strut;
  });
  return group(
    box([1.1, 0.45, 1.3], "#4a5058", [0, 0, 0]),
    mesh(new THREE.SphereGeometry(0.26, 10, 8), "#101418", [0, -0.38, 0.5]),
    ...struts,
    ...arms,
  );
};

const MODELS: Readonly<Record<FlyerKind, () => THREE.Group>> = { transport, jet, uav, quad };

/** Condensation trail behind high, fast aircraft, fading with distance. */
const trail = (offsets: readonly number[], from: number, length: number): THREE.Group =>
  group(
    ...offsets.map((x) => {
      const geometry = new THREE.PlaneGeometry(0.9, length, 1, 12);
      geometry.rotateX(-Math.PI / 2);
      const position = geometry.getAttribute("position");
      const colours: number[] = [];
      for (let i = 0; i < position.count; i++) {
        const t = 0.5 - position.getZ(i) / length;
        position.setX(i, position.getX(i) * (0.6 + t * 3));
        colours.push(1, 1, 1, 0.4 * (1 - t) * Math.min(1, t * 10));
      }
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 4));
      const ribbon = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      ribbon.position.set(x, 0.2, from - length / 2);
      return ribbon;
    }),
  );

const TRAILS: Partial<Record<FlyerKind, () => THREE.Group>> = {
  transport: () => trail([-9, -4.6, 4.6, 9], -1, 90),
  jet: () => trail([-4.9, 4.9], -3, 55),
};

export type Distances = { readonly jet: number; readonly prop: number };

export const createTraffic = () => {
  const object = new THREE.Group();
  const held = new Map<string, THREE.Group>();

  return {
    object,
    /** Moves every aircraft to its place and reports how near the loudest are. */
    update: (time: number, listener: THREE.Vector3, dt: number): Distances => {
      const flyers = trafficAt(time);
      const present = new Set(flyers.map((f) => f.id));
      for (const [id, model] of held) {
        if (present.has(id)) continue;
        object.remove(model);
        held.delete(id);
      }
      const nearest = { jet: Infinity, prop: Infinity };
      for (const flyer of flyers) {
        let model = held.get(flyer.id);
        if (!model) {
          model = MODELS[flyer.kind]();
          const wake = TRAILS[flyer.kind]?.();
          if (wake) model.add(wake);
          held.set(flyer.id, model);
          object.add(model);
        }
        model.position.set(flyer.pos.x, flyer.height, flyer.pos.z);
        // A turn to the right drops the right wing, which is -x on the model.
        model.rotation.set(0, flyer.heading, -flyer.bank, "YXZ");
        for (const part of model.children) {
          if (part.name === "prop") part.rotation.z += dt * 31;
          if (part.name === "lift") part.rotation.z += dt * 37;
        }
        const kind = flyer.kind === "jet" ? "jet" : "prop";
        nearest[kind] = Math.min(nearest[kind], model.position.distanceTo(listener));
      }
      return nearest;
    },
  };
};
