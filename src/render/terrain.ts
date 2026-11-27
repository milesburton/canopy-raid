import * as THREE from "three";
import {
  forest,
  noise,
  RIVER_HALF_WIDTH,
  riverDistance,
  riverPoints,
  type Tree,
} from "../sim/forest.ts";
import { vec } from "../sim/math.ts";
import { SITES } from "../sim/mission.ts";

const SIZE = 640;

const ground = (): THREE.Mesh => {
  const geometry = new THREE.PlaneGeometry(SIZE, SIZE, 220, 220);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  const colours = new Float32Array(position.count * 3);
  const dark = new THREE.Color("#274d24");
  const light = new THREE.Color("#4d7a2f");
  const dirt = new THREE.Color("#8a6b42");
  const sand = new THREE.Color("#b29a63");
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const p = vec(position.getX(i), position.getZ(i));
    colour
      .copy(dark)
      .lerp(light, noise(p.x / 22, p.z / 22) * 0.75 + noise(p.x / 6, p.z / 6) * 0.25);
    const bank = riverDistance(p) - RIVER_HALF_WIDTH;
    if (bank < 5) colour.lerp(sand, 1 - Math.max(0, bank) / 5);
    for (const site of SITES) {
      const d = Math.hypot(p.x - site.pos.x, p.z - site.pos.z) + noise(p.x / 5, p.z / 5) * 7;
      if (d < site.radius) colour.lerp(dirt, Math.min(1, (site.radius - d) / 5));
    }
    colour.toArray(colours, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  return mesh;
};

const river = (): THREE.Mesh => {
  const curve = new THREE.CatmullRomCurve3(
    riverPoints().map((p) => new THREE.Vector3(p.x, 0.12, p.z)),
  );
  const points = curve.getPoints(220);
  const vertices: number[] = [];
  const indices: number[] = [];
  points.forEach((p, i) => {
    const tangent = curve.getTangent(i / (points.length - 1));
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    const width = RIVER_HALF_WIDTH * (0.85 + noise(i / 9, 3) * 0.35);
    for (const k of [width, -width]) vertices.push(p.x + side.x * k, p.y, p.z + side.z * k);
    if (i > 0) {
      const n = i * 2;
      indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshPhongMaterial({ color: "#2f6f86", shininess: 80, side: THREE.DoubleSide }),
  );
};

const trees = (): THREE.Object3D => {
  const places = forest();
  const group = new THREE.Group();
  const dummy = new THREE.Object3D();
  const colour = new THREE.Color();
  const layer = (
    geometry: THREE.BufferGeometry,
    base: string,
    subset: readonly Tree[],
    height: number,
    squash: number,
  ) => {
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshLambertMaterial({ flatShading: true }),
      subset.length,
    );
    subset.forEach((tree, i) => {
      dummy.position.set(tree.pos.x, height * tree.size, tree.pos.z);
      dummy.scale.set(tree.size, tree.size * squash, tree.size);
      dummy.rotation.y = tree.shade * Math.PI * 2;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      // Scaling keeps every shade above black; HSL offsets in linear space do not.
      mesh.setColorAt(i, colour.set(base).multiplyScalar(0.75 + tree.shade * 0.6));
    });
    group.add(mesh);
  };
  const broad = places.filter((p) => !p.palm);
  const palms = places.filter((p) => p.palm);
  layer(new THREE.CylinderGeometry(0.3, 0.45, 3, 5), "#4a3522", places, 1.5, 1);
  layer(new THREE.IcosahedronGeometry(2.6, 0), "#23551f", broad, 3.6, 0.8);
  layer(new THREE.IcosahedronGeometry(1.5, 0), "#37702a", broad, 5.2, 0.8);
  layer(new THREE.ConeGeometry(3.2, 1.4, 7), "#4f8a2e", palms, 4.2, 1);
  return group;
};

export const buildTerrain = (): THREE.Group => new THREE.Group().add(ground(), river(), trees());
