import * as THREE from "three";
import { noise } from "../sim/forest.ts";
import { random } from "../sim/math.ts";

/** Repeatable numbers in [0, 1). */
export const scatter = (seed: number) => {
  let state = seed;
  return () => {
    const [value, next] = random(state);
    state = next;
    return value;
  };
};

/** A spray of individual leaves with gaps between them, in pale tones ready to be tinted. */
const leafSpray = (): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const roll = scatter(5);
  for (let i = 0; i < 620; i++) {
    const angle = roll() * Math.PI * 2;
    const out = Math.sqrt(roll()) * size * 0.45;
    const x = size / 2 + Math.cos(angle) * out;
    const y = size / 2 + Math.sin(angle) * out;
    // Leaves nearer the top of the spray catch more light.
    const light = Math.round(140 + (1 - y / size) * 70 + roll() * 45);
    c.fillStyle = `rgb(${light - 12},${light},${light - 30})`;
    c.beginPath();
    c.ellipse(x, y, 7 + roll() * 6, 3 + roll() * 3, roll() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/**
 * Leaves are lit by the direction they sit on the crown, so that both sides of a card match.
 */
export const leafMaterial = (): THREE.MeshLambertMaterial => {
  const material = new THREE.MeshLambertMaterial({
    map: leafSpray(),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"),
    );
  };
  return material;
};

/** A ball of leaves: centre x, y, z and radius. */
export type Clump = readonly [number, number, number, number];

/** Crossed cards of leaves filling each clump, shaded darker underneath. */
export const crownOf = (
  clumps: readonly Clump[],
  cards: number,
  seed: number,
): THREE.BufferGeometry => {
  const roll = scatter(seed);
  const low = Math.min(...clumps.map(([, y, , r]) => y - r));
  const high = Math.max(...clumps.map(([, y, , r]) => y + r));
  const middle = new THREE.Vector3(0, (low + high) / 2 - 0.6, 0);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colours: number[] = [];
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ] as const;
  const point = new THREE.Vector3();
  for (const [x, y, z, r] of clumps) {
    for (let n = 0; n < cards; n++) {
      const turn = new THREE.Euler(
        (roll() - 0.5) * 2.2,
        (n / cards) * Math.PI + roll(),
        roll() * 6,
      );
      for (const [u, v] of corners) {
        point.set((u - 0.5) * r * 2.1, (v - 0.5) * r * 1.8, 0).applyEuler(turn);
        point.add(new THREE.Vector3(x, y, z));
        positions.push(point.x, point.y, point.z);
        uvs.push(u, v);
        const height = Math.min(1, Math.max(0, (point.y - low) / (high - low)));
        const shade = 0.6 + height * 0.55 + noise(point.x * 2, point.z * 2) * 0.2;
        colours.push(shade, shade, shade);
        point.sub(middle).normalize();
        normals.push(point.x, point.y, point.z);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
};
