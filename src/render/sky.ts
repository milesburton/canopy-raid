import * as THREE from "three";
import { layered } from "../sim/relief.ts";

/** Colour of the air at the horizon: distant land fades into it. */
export const HAZE = new THREE.Color("#b4c4cc");
export const SUN_DIRECTION = new THREE.Vector3(-0.5, 0.74, 0.42).normalize();

const WIDTH = 1024;
const HEIGHT = 512;

const mix = (a: readonly number[], b: readonly number[], t: number) =>
  a.map((v, i) => v + ((b[i] as number) - v) * t);

/** A painted sky: deep blue overhead, haze at the horizon and broken cloud. */
const paintSky = (): THREE.CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  const image = c.createImageData(WIDTH, HEIGHT);
  const zenith = [72, 112, 160];
  const mid = [132, 168, 198];
  const horizon = [180, 196, 204];
  const cloud = [236, 238, 236];
  // Only the upper half of the sphere is ever seen above the horizon.
  for (let y = 0; y < HEIGHT; y++) {
    const up = Math.max(0, 1 - (y / HEIGHT) * 2);
    for (let x = 0; x < WIDTH; x++) {
      const around = (x / WIDTH) * Math.PI * 2;
      const clear =
        up < 0.3 ? mix(horizon, mid, up / 0.3) : mix(mid, zenith, Math.min(1, (up - 0.3) / 0.6));
      let colour = clear;
      if (up > 0.02) {
        // Project onto a flat layer overhead, so cloud shrinks towards the horizon.
        const reach = 1 / (up + 0.12);
        const density = layered(
          Math.sin(around) * reach * 1.7 + 9,
          Math.cos(around) * reach * 1.7 + 4,
          5,
        );
        const cover = Math.min(1, Math.max(0, (density - 0.5) * 4)) * Math.min(1, up * 5);
        colour = mix(clear, mix(cloud, [176, 186, 196], Math.max(0, density - 0.68) * 3), cover);
      }
      image.data.set([...colour, 255], (y * WIDTH + x) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
};

export const buildSky = (): THREE.Mesh => {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3500, 48, 24),
    new THREE.MeshBasicMaterial({
      map: paintSky(),
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
};
