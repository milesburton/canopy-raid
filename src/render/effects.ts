import * as THREE from "three";

/** Soft-edged particles for fire, smoke and dust. */
export type Puff = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly colour: string;
  readonly size: number;
  readonly life: number;
  /** Upward speed. */
  readonly rise?: number;
  /** Adds light, as flame does. */
  readonly glow?: boolean;
  readonly opacity?: number;
};

type Live = { sprite: THREE.Sprite; age: number; puff: Puff };

/** A ragged round blot, solid in the middle and clear at the edge. */
const blot = (): THREE.CanvasTexture => {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d") as CanvasRenderingContext2D;
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4;
    const out = (i / 26) * size * 0.26;
    const x = size / 2 + Math.cos(angle) * out;
    const y = size / 2 + Math.sin(angle) * out;
    const radius = size * 0.22;
    const fade = c.createRadialGradient(x, y, 0, x, y, radius);
    fade.addColorStop(0, "rgba(255,255,255,0.35)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = fade;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
};

export const createParticles = (scene: THREE.Scene) => {
  const map = blot();
  let live: Live[] = [];

  const drop = ({ sprite }: Live) => {
    scene.remove(sprite);
    sprite.material.dispose();
  };

  return {
    add: (puff: Puff) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map,
          color: puff.colour,
          transparent: true,
          depthWrite: false,
          blending: puff.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
          rotation: Math.random() * Math.PI * 2,
        }),
      );
      sprite.position.set(puff.x, puff.y, puff.z);
      scene.add(sprite);
      live.push({ sprite, age: 0, puff });
    },
    update: (dt: number) => {
      live = live.filter((p) => {
        p.age += dt;
        const t = p.age / p.puff.life;
        if (t >= 1) {
          drop(p);
          return false;
        }
        p.sprite.scale.setScalar(p.puff.size * (0.6 + t * 1.6));
        p.sprite.position.y += (p.puff.rise ?? 0) * dt;
        p.sprite.material.opacity = (p.puff.opacity ?? 1) * (1 - t) * Math.min(1, t * 8 + 0.25);
        return true;
      });
    },
    clear: () => {
      for (const p of live) drop(p);
      live = [];
    },
  };
};
