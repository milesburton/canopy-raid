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

/** Keys that act once when pressed rather than while held. */
export const SHORTCUTS = {
  camera: ["KeyC"],
  map: ["KeyM"],
  menu: ["Escape", "KeyP"],
  mute: ["KeyN"],
} as const;

export const isShortcut = (action: keyof typeof SHORTCUTS, code: string): boolean =>
  (SHORTCUTS[action] as readonly string[]).includes(code);

const NAMES: Readonly<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  PageUp: "Page Up",
  PageDown: "Page Down",
  Space: "Space",
  Escape: "Esc",
};

/** What a key is called on the keyboard, from its KeyboardEvent.code. */
export const keyLabel = (code: string): string => NAMES[code] ?? code.replace(/^Key|^Digit/, "");

/** Keys for paired actions, as "W / S or ↑ / ↓". */
const paired = (a: readonly string[], b: readonly string[]): string =>
  a
    .map((code, i) =>
      [code, b[i]]
        .filter(Boolean)
        .map((c) => keyLabel(c as string))
        .join(" / "),
    )
    .join(" or ");
const either = (codes: readonly string[]): string => codes.map(keyLabel).join(" or ");

/** The controls card, built from the bindings so that it always matches them. */
export const CONTROLS: readonly (readonly [keys: string, does: string])[] = [
  [paired(BINDINGS.forward, BINDINGS.back), "Fly forwards and back"],
  [paired(BINDINGS.left, BINDINGS.right), "Turn"],
  [paired(BINDINGS.slideLeft, BINDINGS.slideRight), "Slide sideways"],
  [paired(BINDINGS.climb, BINDINGS.descend), "Climb and descend"],
  [either(BINDINGS.cannon), "Cannon"],
  [either(BINDINGS.rocket), "Rockets"],
  [either(BINDINGS.missile), "Guided missiles"],
  ["Hover slowly", "Winch up supplies and people"],
  [either(SHORTCUTS.camera), "Change view: chase, cockpit, overhead"],
  [either(SHORTCUTS.map), "Mission map"],
  [either(SHORTCUTS.menu), "Menu and pause"],
  [either(SHORTCUTS.mute), "Sound on or off"],
];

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
