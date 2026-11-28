import { CAMERAS, type CameraMode } from "./instruments.ts";

/** Graphics detail: `auto` steps down on a slow machine; the others are fixed. */
export const DETAILS = ["auto", "full", "reduced"] as const;
export type Detail = (typeof DETAILS)[number];

export type Settings = {
  readonly muted: boolean;
  readonly camera: CameraMode;
  readonly detail: Detail;
};

export const DEFAULT_SETTINGS: Settings = { muted: false, camera: "chase", detail: "auto" };

const oneOf = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  list.find((item) => item === value) ?? fallback;

/** Reads saved settings, keeping the default for anything missing or unrecognised. */
export const parseSettings = (saved: string | null): Settings => {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(saved ?? "{}");
    if (parsed && typeof parsed === "object") raw = parsed as Record<string, unknown>;
  } catch {
    // A damaged entry is ignored rather than stopping the game.
  }
  return {
    muted: typeof raw.muted === "boolean" ? raw.muted : DEFAULT_SETTINGS.muted,
    camera: oneOf(CAMERAS, raw.camera, DEFAULT_SETTINGS.camera),
    detail: oneOf(DETAILS, raw.detail, DEFAULT_SETTINGS.detail),
  };
};

/** The value after `value` in `list`, wrapping round. */
export const cycle = <T>(list: readonly T[], value: T): T =>
  list[(list.indexOf(value) + 1) % list.length] as T;
