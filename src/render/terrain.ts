import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { PERIMETER, toWorld } from "../sim/base.ts";
import {
  BRIDGE,
  forest,
  noise,
  RIVER_HALF_WIDTH,
  ROADS,
  riverDistance,
  riverPoints,
  roadCrossings,
  type Tree,
} from "../sim/forest.ts";
import { SITES } from "../sim/mission.ts";
import { bedDepth, groundHeight, layered } from "../sim/relief.ts";
import type { Vec } from "../sim/types.ts";
import { type Clump, crownOf, leafMaterial, scatter } from "./foliage.ts";
import { box, group } from "./models.ts";

const SIZE = 640;
const PIXELS = 2048;
const REACH = 3000;
const FOREST = "#35452a";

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

  c.fillStyle = FOREST;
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

  // Fade into the plain forest colour of the land beyond.
  const margin = 50 * k;
  for (const [x0, y0, x1, y1] of [
    [0, 0, margin, 0],
    [PIXELS, 0, PIXELS - margin, 0],
    [0, 0, 0, margin],
    [0, PIXELS, 0, PIXELS - margin],
  ] as const) {
    const fade = c.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, FOREST);
    fade.addColorStop(1, `${FOREST}00`);
    c.fillStyle = fade;
    c.fillRect(0, 0, PIXELS, PIXELS);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  // Canvas rows run along +z, which a flipped texture would reverse.
  texture.flipY = false;
  return texture;
};

/** Grid lines: close together over the mission area, spreading out towards the horizon. */
const gridLines = (): readonly number[] => {
  const inner = Array.from({ length: SIZE / 3.2 + 1 }, (_, i) => -SIZE / 2 + i * 3.2);
  const outer: number[] = [];
  let at = SIZE / 2;
  let step = 3.2;
  while (at < REACH) {
    step = Math.min(48, step * 1.16);
    at += step;
    outer.push(at);
  }
  return [...outer.map((v) => -v).reverse(), ...inner, ...outer];
};

/** Fine grain, so that the ground keeps its texture close up. */
const grain = (): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const image = c.createImageData(size, size);
  const roll = scatter(23);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const v = 128 + (noise(x / 5, y / 5) - 0.5) * 110 + (roll() - 0.5) * 90;
    image.data.set([v, v, v, 255], i * 4);
  }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
};

const grained = (
  material: THREE.MeshLambertMaterial,
  detail: THREE.Texture,
): THREE.MeshLambertMaterial => {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.detail = { value: detail };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D detail;\nvarying vec2 vPlace;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float fine = texture2D(detail, vPlace * 0.09).r;
        float broad = texture2D(detail, vPlace * 0.011).r;
        diffuseColor.rgb *= 0.3 + fine * 0.8 + broad * 0.6;`,
      );
  };
  return material;
};

/** Forest on the lower slopes, bare rock where it is high or steep. */
const landColour = (x: number, z: number, height: number, level: number): THREE.Color => {
  const patch = layered(x / 60, z / 60, 3);
  const forestTone = new THREE.Color(FOREST).multiplyScalar(0.7 + patch * 0.7);
  const rock = new THREE.Color("#756e60").multiplyScalar(0.8 + patch * 0.4);
  const bare = Math.max((0.8 - level) * 3.5, (height - 120) / 60);
  return forestTone.lerp(rock, Math.min(1, Math.max(0, bare)));
};

/** One sheet of land: painted where the mission happens, coloured by height beyond. */
const ground = (): THREE.Mesh => {
  const lines = gridLines();
  const n = lines.length;
  const positions = new Float32Array(n * n * 3);
  const uvs = new Float32Array(n * n * 2);
  lines.forEach((z, row) => {
    lines.forEach((x, col) => {
      const i = row * n + col;
      positions.set([x, groundHeight({ x, z }) - bedDepth({ x, z }), z], i * 3);
      uvs.set([x / SIZE + 0.5, z / SIZE + 0.5], i * 2);
    });
  });
  const painted: number[] = [];
  const far: number[] = [];
  for (let row = 0; row < n - 1; row++) {
    for (let col = 0; col < n - 1; col++) {
      const x = ((lines[col] as number) + (lines[col + 1] as number)) / 2;
      const z = ((lines[row] as number) + (lines[row + 1] as number)) / 2;
      const target = Math.max(Math.abs(x), Math.abs(z)) < SIZE / 2 ? painted : far;
      const a = row * n + col;
      target.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex([...painted, ...far]);
  geometry.addGroup(0, painted.length, 0);
  geometry.addGroup(painted.length, far.length, 1);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute("normal");
  const colours = new Float32Array(n * n * 3);
  for (let i = 0; i < n * n; i++) {
    const [x, height, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    landColour(x as number, z as number, height as number, normals.getY(i)).toArray(colours, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  const detail = grain();
  const mesh = new THREE.Mesh(geometry, [
    grained(new THREE.MeshLambertMaterial({ map: paintGround() }), detail),
    grained(new THREE.MeshLambertMaterial({ vertexColors: true }), detail),
  ]);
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
  texture.repeat.set(220, 2.5);
  texture.anisotropy = 8;
  return texture;
};

/** The water's surface sits at ground level; the drawn bed dips below it. */
const WATER_LEVEL = 0;

const river = (bump: THREE.Texture): THREE.Mesh => {
  const curve = new THREE.CatmullRomCurve3(
    riverPoints().map((p) => new THREE.Vector3(p.x, WATER_LEVEL, p.z)),
    false,
    "catmullrom",
    0.2,
  );
  const points = curve.getSpacedPoints(900);
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const edges: THREE.Vector3[][] = [[], []];
  points.forEach((p, i) => {
    const along = i / (points.length - 1);
    const tangent = curve.getTangentAt(along);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const width = RIVER_HALF_WIDTH * (0.85 + noise(i / 9, 3) * 0.35);
    [width, -width].forEach((k, e) => {
      const edge = edges[e] as THREE.Vector3[];
      const next = p.clone().addScaledVector(side, k);
      // On the inside of a tight bend the edge would double back and fold the surface over
      // itself, which flickers; hold it still there instead.
      const previous = edge[edge.length - 1];
      const point = previous && next.clone().sub(previous).dot(tangent) < 0 ? previous : next;
      edge.push(point);
      vertices.push(point.x, point.y, point.z);
    });
    uvs.push(along, 0, along, 1);
    if (i > 0) {
      const n = i * 2;
      // Wound to face upwards, so the surface is lit from above.
      indices.push(n - 2, n, n - 1, n - 1, n, n + 1);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  // The water is level: every normal points straight up, whatever the winding.
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      Array.from({ length: vertices.length }, (_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  const water = new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({
      color: "#5c6e6a",
      emissive: "#18242a",
      specular: "#4f6066",
      shininess: 90,
      bumpMap: bump,
      bumpScale: 0.35,
      // Far off, depth precision runs out; keep the water drawn in front of the banks.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  water.receiveShadow = true;
  return water;
};

const bridges = (): THREE.Group =>
  group(
    ...roadCrossings().map(({ pos, heading }) => {
      const { length } = BRIDGE;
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
const BROAD: readonly Clump[] = [
  [0, 4.1, 0, 1.75],
  [1.25, 3.5, 0.2, 1.25],
  [-1.1, 3.6, 0.7, 1.3],
  [-0.2, 3.4, -1.3, 1.25],
  [0.3, 5.1, 0.2, 1.15],
  [0.7, 4.0, 1.25, 1.05],
];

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
const GREENS = ["#637f3c", "#546c34", "#74893f", "#87904a", "#4a6232"];

type Placed = {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
  readonly count: number;
  readonly place: (dummy: THREE.Object3D, i: number) => void;
  readonly tint?: (i: number) => THREE.Color;
};

const instances = ({ geometry, material, count, place, tint }: Placed): THREE.InstancedMesh => {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (tint) mesh.setColorAt(i, tint(i));
  }
  mesh.computeBoundingSphere();
  return mesh;
};

const cellsOf = <T extends { readonly pos: Vec }>(items: readonly T[], size: number) => {
  const cells = new Map<string, T[]>();
  for (const item of items) {
    const key = `${Math.floor(item.pos.x / size)},${Math.floor(item.pos.z / size)}`;
    const cell = cells.get(key);
    if (cell) cell.push(item);
    else cells.set(key, [item]);
  }
  return [...cells.values()];
};

const green = (shade: number): THREE.Color =>
  new THREE.Color(GREENS[Math.floor(shade * 97) % GREENS.length] as string).multiplyScalar(
    0.8 + shade * 0.5,
  );

/** A group of trees drawn in full when close and as simple crowns when far. */
type Stand = {
  readonly centre: THREE.Vector3;
  readonly near: THREE.Group;
  readonly far: THREE.Mesh;
};

const vegetation = (): readonly Stand[] => {
  const bark = new THREE.MeshLambertMaterial({ color: "#5b4a36" });
  const leaves = leafMaterial();
  const fronds = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const trunk = new THREE.CylinderGeometry(0.22, 0.42, 4.2, 6);
  trunk.translate(0, 2.1, 0);
  const crowns = { broad: crownOf(BROAD, 6, 2), palm: palmCrown() };
  const bush = crownOf([[0, 0.2, 0, 1.3]], 4, 7);
  const simple = crownOf(
    [
      [0, 4, 0, 2.3],
      [0.5, 3.4, -0.4, 1.7],
    ],
    3,
    11,
  );

  return cellsOf(forest(), CELL).map((trees) => {
    const broad = trees.filter((t) => !t.palm);
    const palms = trees.filter((t) => t.palm);
    const stand = (subset: readonly Tree[]) => (dummy: THREE.Object3D, i: number) => {
      const tree = subset[i] as Tree;
      dummy.position.set(tree.pos.x, groundHeight(tree.pos), tree.pos.z);
      dummy.scale.setScalar(tree.size);
      dummy.rotation.y = tree.shade * Math.PI * 2;
    };
    const shadeOf = (subset: readonly Tree[]) => (i: number) => green((subset[i] as Tree).shade);
    const near = [
      instances({ geometry: trunk, material: bark, count: trees.length, place: stand(trees) }),
      instances({
        geometry: crowns.broad,
        material: leaves,
        count: broad.length,
        place: stand(broad),
        tint: shadeOf(broad),
      }),
      instances({
        geometry: crowns.palm,
        material: fronds,
        count: palms.length,
        place: stand(palms),
        tint: () => new THREE.Color("#8aa648"),
      }),
      instances({
        geometry: bush,
        material: leaves,
        count: trees.length,
        place: (dummy, i) => {
          const tree = trees[i] as Tree;
          const angle = tree.shade * 40 + i;
          const pos = {
            x: tree.pos.x + Math.sin(angle) * 2.4,
            z: tree.pos.z + Math.cos(angle) * 2.4,
          };
          dummy.position.set(pos.x, groundHeight(pos) + 0.4, pos.z);
          dummy.scale.setScalar(0.7 + tree.shade * 0.7);
          dummy.rotation.y = angle;
        },
        tint: shadeOf(trees),
      }),
    ];
    for (const mesh of near) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    const far = instances({
      geometry: simple,
      material: leaves,
      count: trees.length,
      place: stand(trees),
      tint: shadeOf(trees),
    });
    const centre = trees
      .reduce((sum, t) => sum.add(new THREE.Vector3(t.pos.x, 0, t.pos.z)), new THREE.Vector3())
      .divideScalar(trees.length);
    return { centre, near: new THREE.Group().add(...near), far };
  });
};

/** Simple crowns covering the hills around the mission area. */
const outerForest = (): THREE.Group => {
  const spacing = 10;
  const reach = 70;
  const places: { pos: Vec; shade: number }[] = [];
  const roll = scatter(41);
  for (let i = -reach; i <= reach; i++) {
    for (let j = -reach; j <= reach; j++) {
      const pos = { x: i * spacing + (roll() - 0.5) * 9, z: j * spacing + (roll() - 0.5) * 9 };
      const shade = roll();
      const inside = Math.max(Math.abs(pos.x), Math.abs(pos.z)) < 298;
      if (inside || riverDistance(pos) < RIVER_HALF_WIDTH + 5) continue;
      if (noise(pos.x / 70, pos.z / 70 + 8) + shade < 0.75 || groundHeight(pos) > 110) continue;
      places.push({ pos, shade });
    }
  }
  const crown = leafy(new THREE.IcosahedronGeometry(4, 1).scale(1, 0.8, 1), 3, -3, 3);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  return new THREE.Group().add(
    ...cellsOf(places, 200).map((cell) =>
      instances({
        geometry: crown,
        material,
        count: cell.length,
        place: (dummy, i) => {
          const { pos, shade } = cell[i] as (typeof places)[number];
          dummy.position.set(pos.x, groundHeight(pos) + 2, pos.z);
          dummy.scale.setScalar(0.7 + shade * 0.8);
          dummy.rotation.y = shade * 9;
        },
        tint: (i) => green((cell[i] as (typeof places)[number]).shade),
      }),
    ),
  );
};

export type Terrain = {
  readonly object: THREE.Group;
  /** Moves the water and chooses how much detail each stand of trees needs from here. */
  readonly update: (dt: number, eye: THREE.Vector3) => void;
  /** Draws less, for slow machines. */
  readonly reduce: () => void;
  /** Draws everything again. */
  readonly restore: () => void;
};

export const buildTerrain = (): Terrain => {
  const bump = ripples();
  const stands = vegetation();
  const surround = outerForest();
  let detailRange = 190;
  return {
    object: new THREE.Group().add(
      ground(),
      river(bump),
      bridges(),
      surround,
      ...stands.flatMap((s) => [s.near, s.far]),
    ),
    update: (dt, eye) => {
      bump.offset.x -= dt * 0.12;
      for (const stand of stands) {
        const close = Math.hypot(eye.x - stand.centre.x, eye.z - stand.centre.z) < detailRange;
        stand.near.visible = close;
        stand.far.visible = !close;
      }
    },
    reduce: () => {
      detailRange = 70;
      surround.visible = false;
    },
    restore: () => {
      detailRange = 190;
      surround.visible = true;
    },
  };
};
