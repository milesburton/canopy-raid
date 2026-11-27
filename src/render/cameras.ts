import * as THREE from "three";
import type { CameraMode } from "../instruments.ts";
import { angleDiff, forward, rightOf } from "../sim/math.ts";
import { groundHeight } from "../sim/relief.ts";
import type { Heli } from "../sim/types.ts";

const OVERHEAD_HALF_HEIGHT = 38;
const OVERHEAD_OFFSET = new THREE.Vector3(-90, 105, -90);

/** The three ways of looking at the flight: from behind, from the cockpit and from above. */
export const createCameras = () => {
  const lens = new THREE.PerspectiveCamera(62, 1, 1.2, 8000);
  const plan = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
  const focus = new THREE.Vector3();
  let trailing = 0;
  let height = 0;
  let settled = false;

  const chase = (heli: Heli, y: number, dt: number) => {
    // The chase camera swings round a little behind the aircraft.
    trailing = settled
      ? trailing + angleDiff(trailing, heli.heading) * Math.min(1, dt * 4)
      : heli.heading;
    const back = forward(trailing);
    const x = heli.pos.x - back.x * 23;
    const z = heli.pos.z - back.z * 23;
    // Stay clear of rising ground behind.
    const wanted = Math.max(y + 8.5, groundHeight({ x, z }) + 11);
    height = settled ? height + (wanted - height) * Math.min(1, dt * 5) : wanted;
    lens.position.set(x, height, z);
    lens.lookAt(heli.pos.x + back.x * 22, y - 1.5, heli.pos.z + back.z * 22);
  };

  const cockpit = (heli: Heli, y: number) => {
    const ahead = forward(heli.heading);
    const side = rightOf(heli.heading);
    lens.position.set(heli.pos.x + ahead.x * 2.6, y + 0.9, heli.pos.z + ahead.z * 2.6);
    lens.lookAt(
      lens.position.x + ahead.x * 10,
      lens.position.y - 1.7,
      lens.position.z + ahead.z * 10,
    );
    // The view leans with the airframe.
    lens.rotateZ(-(heli.vel.x * side.x + heli.vel.z * side.z) * 0.006);
    lens.rotateX(-(heli.vel.x * ahead.x + heli.vel.z * ahead.z) * 0.0025);
  };

  const overhead = (heli: Heli, y: number, dt: number) => {
    const lead = new THREE.Vector3(
      heli.pos.x + heli.vel.x * 0.5,
      y - 4,
      heli.pos.z + heli.vel.z * 0.5,
    );
    if (settled) focus.lerp(lead, Math.min(1, dt * 4));
    else focus.copy(lead);
    plan.position.copy(focus).add(OVERHEAD_OFFSET);
    plan.lookAt(focus);
  };

  let last: CameraMode | null = null;
  return {
    reset: () => {
      settled = false;
    },
    resize: (width: number, tall: number) => {
      const aspect = width / tall;
      lens.aspect = aspect;
      // Narrow screens widen the lens so that as much is visible side to side.
      lens.fov = aspect >= 1.4 ? 62 : Math.min(85, 62 * (1.4 / aspect) ** 0.6);
      lens.updateProjectionMatrix();
      const half = Math.max(OVERHEAD_HALF_HEIGHT, (OVERHEAD_HALF_HEIGHT * 1.3) / aspect);
      Object.assign(plan, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
      plan.updateProjectionMatrix();
    },
    /** Points the camera for this view and returns it. `y` is the aircraft's drawn height. */
    aim: (mode: CameraMode, heli: Heli, y: number, dt: number): THREE.Camera => {
      if (mode !== last) settled = false;
      last = mode;
      if (mode === "chase") chase(heli, y, dt);
      else if (mode === "cockpit") cockpit(heli, y);
      else overhead(heli, y, dt);
      settled = true;
      const camera = mode === "overhead" ? plan : lens;
      camera.updateMatrixWorld();
      return camera;
    },
  };
};
