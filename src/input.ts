import type { Axis, Input } from "./sim/types.ts";

/** Keys are KeyboardEvent.code values, so the layout does not matter. */
export const BINDINGS = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  slideLeft: ["KeyQ"],
  slideRight: ["KeyE"],
  climb: ["KeyR", "PageUp"],
  descend: ["KeyF", "PageDown"],
  cannon: ["Space"],
  rocket: ["KeyJ", "KeyZ"],
  missile: ["KeyK", "KeyX"],
} as const;

export const isGameKey = (code: string): boolean =>
  Object.values(BINDINGS).some((codes) => (codes as readonly string[]).includes(code));

export const readInput = (pressed: ReadonlySet<string>): Input => {
  const held = (action: keyof typeof BINDINGS) => BINDINGS[action].some((c) => pressed.has(c));
  const axis = (positive: boolean, negative: boolean): Axis =>
    positive === negative ? 0 : positive ? 1 : -1;
  return {
    thrust: axis(held("forward"), held("back")),
    turn: axis(held("right"), held("left")),
    strafe: axis(held("slideRight"), held("slideLeft")),
    climb: axis(held("climb"), held("descend")),
    cannon: held("cannon"),
    rocket: held("rocket"),
    missile: held("missile"),
  };
};
