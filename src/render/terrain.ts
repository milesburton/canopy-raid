import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PERIMETER, toWorld } from "../sim/base.ts";
import {
  forest,
  noise,
  RIVER_HALF_WIDTH,
  ROADS,
  riverPoints,
  roadCrossings,
  type Tree,
} from "../sim/forest.ts";
import { random } from "../sim/math.ts";
import { SITES } from "../sim/mission.ts";
import type { Vec } from "../sim/types.ts";
import { box, group } from "./models.ts";

const SIZE = 640;
const PIXELS = 2048;

/** Repeatable scatter for painted detail. */
const scatter = (seed: number) => {
  let state = seed;
  return () => {
    const [value, next] = random(state);
    state = next;
    return value;
  };
};

/** The ground is one painted texture: forest floor, banks, cleared earth and tracks. */
const paintGround = (): THREE.CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PIXELS;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const k = PIXELS / SIZE;
  const px = (p: Vec): [number, number] => [(p.x + SIZE / 2) * k, (p.z + SIZE / 2) * k];
  const roll = scatter(11);
  const path = (points: readonly Vec[]) => {
    c.beginPath();
    points.forEach((p, i) => {
      if (i === 0) c.moveTo(...px(p));
      else c.lineTo(...px(p));
    });
  };
  const stroke = (points: readonly Vec[], width: number, colour: string, blur = 0) => {
    path(points);
    c.strokeStyle = colour;
    c.lineWidth = width * k;
    c.lineJoin = c.lineCap = "round";
    c.filter = blur ? `blur(${blur * k}px)` : "none";
    c.stroke();
    c.filter = "none";
  };
  const speckle = (count: number, colours: readonly string[], x: () => number, y: () => number) => {
    for (let i = 0; i < count; i++) {
      c.fillStyle = colours[Math.floor(roll() * colours.length)] as string;
      const size = 1 + roll() * 3;
      c.fillRect(x(), y(), size, size);
    }
  };

  c.fillStyle = "#33461f";
  c.fillRect(0, 0, PIXELS, PIXELS);
  // Broad patches of different vegetation.
  for (let i = 0; i < 2600; i++) {
    const x = roll() * PIXELS;
    const y = roll() * PIXELS;
    const radius = 12 + roll() * 60;
    const tone = ["#25391a", "#48602a", "#5b6a30", "#3b3c22"][Math.floor(roll() * 4)] as string;
    const glow = c.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `${tone}b0`);
    glow.addColorStop(1, `${tone}00`);
    c.fillStyle = glow;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  stroke(riverPoints(), RIVER_HALF_WIDTH * 2 + 11, "#7d6b45", 2.5);
  stroke(riverPoints(), RIVER_HALF_WIDTH * 2 + 4, "#57482e", 1);
  for (const site of SITES.slice(1)) {
    const [x, y] = px(site.pos);
    const radius = site.radius * k;
    const earth = c.createRadialGradient(x, y, radius * 0.45, x, y, radius);
    earth.addColorStop(0, "#8a6a45f5");
    earth.addColorStop(1, "#8a6a4500");
    c.fillStyle = earth;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    speckle(
      900,
      ["#6d523470", "#a1825a60", "#5a4a3070"],
      () => x + (roll() - 0.5) * radius * 1.4,
      () => y + (roll() - 0.5) * radius * 1.4,
    );
  }
  for (const road of ROADS) {
    stroke(road, 7, "#6a573855", 1.5);
    stroke(road, 4.4, "#927350");
    // Two wheel ruts with grass between them.
    stroke(road, 2.4, "#6f5638");
    stroke(road, 0.8, "#7f7048b0", 0.2);
  }
  // The gravel yard inside the base walls.
  const edge = PERIMETER + 1;
  path([toWorld(-edge, -edge), toWorld(edge, -edge), toWorld(edge, edge), toWorld(-edge, edge)]);
  c.closePath();
  c.fillStyle = "#a2906d";
  c.fill();
  c.save();
  c.clip();
  const [bx, by] = px(toWorld(0, 0));
  const reach = edge * 1.5 * k;
  speckle(
    9000,
    ["#94835f90", "#b3a27d90", "#88795a70"],
    () => bx + (roll() - 0.5) * reach * 2,
    () => by + (roll() - 0.5) * reach * 2,
  );
  c.restore();
  stroke([toWorld(0, 10), toWorld(0, PERIMETER + 3)], 5, "#7d6a49", 0.5);
  speckle(
    110000,
    ["#1c2a12", "#55712f", "#2c3f1a", "#6a6a3a"].map((s) => `${s}70`),
    () => roll() * PIXELS,
    () => roll() * PIXELS,
  );

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // Canvas rows run along +z, which a flipped texture would reverse.
  texture.flipY = false;
  return texture;
};

const ground = (): THREE.Mesh => {
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / SIZE + 0.5, position.getZ(i) / SIZE + 0.5);
  }
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: paintGround() }));
  mesh.receiveShadow = true;
  return mesh;
};

/** A tiling ripple pattern used as the water's bump map. */
const ripples = (): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const image = c.createImageData(size, size);
  const wave = (a: number, b: number, x: number, y: number) =>
    Math.sin(((a * x + b * y) / size) * Math.PI * 2);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = wave(3, 1, x, y) + wave(-2, 5, x, y) * 0.6 + wave(7, -4, x, y) * 0.3;
      const v = 128 + h * 55;
      image.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 1.5);
  return texture;
};

const river = (bump: THREE.Texture): THREE.Mesh => {
  const curve = new THREE.CatmullRomCurve3(
    riverPoints().map((p) => new THREE.Vector3(p.x, 0.12, p.z)),
    false,
    "catmullrom",
    0.2,
  );
  const points = curve.getPoints(260);
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  points.forEach((p, i) => {
    const along = i / (points.length - 1);
    const tangent = curve.getTangent(along);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const width = RIVER_HALF_WIDTH * (0.85 + noise(i / 9, 3) * 0.35);
    for (const k of [width, -width]) vertices.push(p.x + side.x * k, p.y, p.z + side.z * k);
    uvs.push(along, 0, along, 1);
    if (i > 0) {
      const n = i * 2;
      indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const water = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({
      color: "#5b6240",
      specular: "#b9c7a0",
      shininess: 60,
      bumpMap: bump,
      bumpScale: 2.5,
      side: THREE.DoubleSide,
    }),
  );
  water.receiveShadow = true;
  return water;
};

const bridges = (): THREE.Group =>
  group(
    ...roadCrossings().map(({ pos, heading }) => {
      const length = RIVER_HALF_WIDTH * 2 + 8;
      const planks = Array.from({ length: Math.floor(length / 1.1) }, (_, i) =>
        box([4.6, 0.25, 0.95], i % 3 ? "#6d543a" : "#7d6446", [
          0,
          0.9,
          -length / 2 + i * 1.1 + 0.5,
        ]),
      );
      const rails = [-2.4, 2.4].map((x) => box([0.25, 0.25, length], "#4a3826", [x, 1.9, 0]));
      const posts = [-2.4, 2.4].flatMap((x) =>
        [-0.5, -0.17, 0.17, 0.5].map((t) =>
          box([0.35, 2, 0.35], "#4a3826", [x, 1, t * (length - 1)]),
        ),
      );
      const deck = group(...planks, ...rails, ...posts);
      deck.position.set(pos.x, 0, pos.z);
      deck.rotation.y = heading;
      return deck;
    }),
  );

/** Roughens a shape and shades it darker underneath, so foliage does not look moulded. */
const leafy = (
  geometry: THREE.BufferGeometry,
  seed: number,
  low: number,
  high: number,
): THREE.BufferGeometry => {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute("position");
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const jitter = noise(position.getX(i) * 2.3 + seed, (y + position.getZ(i)) * 2.3);
    const height = Math.min(1, Math.max(0, (y - low) / (high - low)));
    colours.fill(0.35 + height * 0.55 + jitter * 0.35, i * 3, i * 3 + 3);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return flat;
};

/** Overlapping clumps. Stays within the crown radius and height the rules assume. */
const broadCrown = (): THREE.BufferGeometry => {
  const clumps: readonly (readonly [number, number, number, number])[] = [
    [0, 4.1, 0, 1.75],
    [1.25, 3.5, 0.2, 1.25],
    [-1.1, 3.6, 0.7, 1.3],
    [-0.2, 3.4, -1.3, 1.25],
    [0.3, 5.1, 0.2, 1.15],
    [0.7, 4.0, 1.25, 1.05],
  ];
  const parts = clumps.map(([x, y, z, r], n) => {
    const ball = new THREE.IcosahedronGeometry(r, 1);
    const position = ball.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i);
      const py = position.getY(i);
      const pz = position.getZ(i);
      // Pull vertices inwards by differing amounts; equal points move equally.
      const k = 0.68 + noise(px * 3.1 + n * 7, (py * 1.7 + pz) * 3.1) * 0.32;
      position.setXYZ(i, px * k + x, py * k * 0.85 + y, pz * k + z);
    }
    ball.computeVertexNormals();
    return leafy(ball, n, 2.2, 6.2);
  });
  return mergeGeometries(parts) as THREE.BufferGeometry;
};

/** Drooping fronds around the top of the trunk. */
const palmCrown = (): THREE.BufferGeometry => {
  const fronds = Array.from({ length: 9 }, (_, n) => {
    const frond = new THREE.PlaneGeometry(0.9, 2.5, 2, 6);
    const position = frond.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const t = position.getY(i) / 2.5 + 0.5;
      const across = position.getX(i) * Math.sin(Math.PI * Math.min(0.95, t + 0.08));
      const serration = Math.round(t * 6) % 2 ? 0.75 : 1;
      position.setXYZ(
        i,
        across * serration,
        4.25 + Math.sin(t * Math.PI * 0.75) * 0.65 - t * t * 0.9 - Math.abs(across) * 0.35,
        t * 2.5,
      );
    }
    frond.rotateY((n / 9) * Math.PI * 2);
    frond.computeVertexNormals();
    return leafy(frond, n, 3, 5);
  });
  return mergeGeometries(fronds) as THREE.BufferGeometry;
};

const CELL = 80;

/** Trees are grouped by area, so that only those near the screen are drawn. */
const vegetation = (): THREE.Group => {
  const cells = new Map<string, Tree[]>();
  for (const tree of forest()) {
    const key = `${Math.floor(tree.pos.x / CELL)},${Math.floor(tree.pos.z / CELL)}`;
    cells.set(key, [...(cells.get(key) ?? []), tree]);
  }
  const bark = new THREE.MeshLambertMaterial({ color: "#5b4a36" });
  const leaves = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const trunk = new THREE.CylinderGeometry(0.22, 0.42, 4.2, 6);
  trunk.translate(0, 2.1, 0);
  const crowns = { broad: broadCrown(), palm: palmCrown() };
  const bush = leafy(new THREE.IcosahedronGeometry(1, 0).scale(1, 0.6, 1), 5, -0.6, 0.6);
  const out = new THREE.Group();
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const greens = ["#36621f", "#2a5220", "#4d7426", "#62802c", "#23451c"];

  const layer = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    subset: readonly Tree[],
    transform: (tree: Tree, i: number) => void,
    tint: ((tree: Tree) => string) | null,
  ) => {
    if (subset.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, subset.length);
    subset.forEach((tree, i) => {
      transform(tree, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (tint) {
        mesh.setColorAt(i, colour.set(tint(tree)).multiplyScalar(0.8 + tree.shade * 0.5));
      }
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  };
  const stand = (tree: Tree) => {
    dummy.position.set(tree.pos.x, 0, tree.pos.z);
    dummy.scale.setScalar(tree.size);
    dummy.rotation.y = tree.shade * Math.PI * 2;
  };
  const green = (tree: Tree) => greens[Math.floor(tree.shade * 97) % greens.length] as string;

  for (const trees of cells.values()) {
    const broad = trees.filter((t) => !t.palm);
    const palms = trees.filter((t) => t.palm);
    layer(trunk, bark, trees, stand, null);
    layer(crowns.broad, leaves, broad, stand, green);
    layer(crowns.palm, leaves, palms, stand, () => "#6c9a2c");
    layer(
      bush,
      leaves,
      trees,
      (tree, i) => {
        const angle = tree.shade * 40 + i;
        dummy.position.set(
          tree.pos.x + Math.sin(angle) * 2.4,
          0.4,
          tree.pos.z + Math.cos(angle) * 2.4,
        );
        dummy.scale.setScalar(0.7 + tree.shade * 0.7);
        dummy.rotation.y = angle;
      },
      green,
    );
  }
  return out;
};

export type Terrain = { readonly object: THREE.Group; readonly animate: (dt: number) => void };

export const buildTerrain = (): Terrain => {
  const bump = ripples();
  return {
    object: new THREE.Group().add(ground(), river(bump), bridges(), vegetation()),
    animate: (dt) => {
      bump.offset.x -= dt * 0.12;
    },
  };
};
