import { vec } from "./math.ts";
import { BASE } from "./mission.ts";
import type { Vec } from "./types.ts";

/**
 * Layout of the forward base. The view draws it and flight has to clear it.
 * Local x runs to screen left and local z to screen up, from the centre of the landing pad.
 */
export type StructureKind =
  | "barrier"
  | "tower"
  | "hangar"
  | "parked"
  | "tent"
  | "command"
  | "mast"
  | "container"
  | "bladder"
  | "truck"
  | "windsock"
  | "light";

export type Structure = {
  readonly kind: StructureKind;
  readonly x: number;
  readonly z: number;
  /** Rotation in the base's own frame, in radians. */
  readonly turn: number;
  /** Footprint radius and height, for obstacle clearance. */
  readonly radius: number;
  readonly height: number;
};

export const PERIMETER = 26;
const GATE = 6;
const BLOCK = 2.4;
/** The base is set square to the screen. */
export const BASE_TURN = Math.PI / 4;

const SIZES: Readonly<Record<StructureKind, readonly [number, number]>> = {
  barrier: [1.5, 2],
  tower: [2, 7],
  hangar: [7, 5.5],
  parked: [6, 4],
  tent: [3, 3],
  command: [4.5, 3.6],
  mast: [1, 11],
  container: [3, 2.6],
  bladder: [3, 1.2],
  truck: [3, 3],
  windsock: [0.6, 5],
  light: [0.6, 6],
};

const item = (kind: StructureKind, x: number, z: number, turn = 0): Structure => {
  const [radius, height] = SIZES[kind];
  return { kind, x, z, turn, radius, height };
};

const wall = (): readonly Structure[] => {
  const steps = Math.round((PERIMETER * 2) / BLOCK);
  return Array.from(
    { length: steps + 1 },
    (_, i) => -PERIMETER + (i * PERIMETER * 2) / steps,
  ).flatMap((t) => [
    // The top side is left open in the middle for the gate.
    ...(Math.abs(t) > GATE ? [item("barrier", t, PERIMETER)] : []),
    item("barrier", t, -PERIMETER),
    ...(Math.abs(t) < PERIMETER
      ? [item("barrier", PERIMETER, t, Math.PI / 2), item("barrier", -PERIMETER, t, Math.PI / 2)]
      : []),
  ]);
};

export const STRUCTURES: readonly Structure[] = [
  ...wall(),
  item("tower", 25, 25),
  item("tower", -25, 25),
  item("tower", 25, -25),
  item("tower", -25, -25),
  item("hangar", 16, -13, Math.PI / 2),
  item("parked", -16, 8, 2.4),
  item("tent", -13, -9),
  item("tent", -20, -9),
  item("tent", -13, -17),
  item("tent", -20, -17),
  item("command", 17, 13),
  item("mast", 22, 19),
  item("container", -6, -21),
  item("container", 1, -21),
  item("container", 8, -21),
  item("bladder", 19, 1),
  item("bladder", 19, -3.5),
  item("truck", -10, 19, Math.PI / 2),
  item("truck", -18, 19, Math.PI / 2),
  item("windsock", -10, -2),
  item("light", 11, 11),
  item("light", -11, 15),
  item("light", 11, -20),
];

export const toWorld = (x: number, z: number): Vec =>
  vec(
    BASE.x + x * Math.cos(BASE_TURN) + z * Math.sin(BASE_TURN),
    BASE.z - x * Math.sin(BASE_TURN) + z * Math.cos(BASE_TURN),
  );

export const obstacles: readonly { pos: Vec; radius: number; height: number }[] = STRUCTURES.map(
  (s) => ({ pos: toWorld(s.x, s.z), radius: s.radius, height: s.height }),
);
