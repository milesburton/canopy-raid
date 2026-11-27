/** Turns simulation values into what the flight instruments read. One unit is one metre. */
export const CAMERAS = ["chase", "cockpit", "overhead"] as const;
export type CameraMode = (typeof CAMERAS)[number];

export const nextCamera = (mode: CameraMode): CameraMode =>
  CAMERAS[(CAMERAS.indexOf(mode) + 1) % CAMERAS.length] as CameraMode;

export const knots = (metresPerSecond: number): number => Math.round(metresPerSecond * 1.943844);

export const feet = (metres: number): number => Math.round(metres * 3.28084);

/** Compass degrees, 0 to 359. Simulation headings run anticlockwise in radians. */
export const compass = (heading: number): number =>
  ((Math.round((-heading * 180) / Math.PI) % 360) + 360) % 360;

export const threeDigits = (degrees: number): string => String(degrees).padStart(3, "0");

export type Tick = { readonly offset: number; readonly label: string | null };

const NAMES: Readonly<Record<number, string>> = { 0: "N", 90: "E", 180: "S", 270: "W" };

/** The marks visible on a heading tape; offset is in degrees from the centre. */
export const headingTicks = (degrees: number, span = 60): readonly Tick[] => {
  const first = Math.ceil((degrees - span) / 5) * 5;
  const count = Math.floor((degrees + span - first) / 5) + 1;
  return Array.from({ length: count }, (_, i) => {
    const mark = first + i * 5;
    const wrapped = ((mark % 360) + 360) % 360;
    const label = wrapped % 30 === 0 ? (NAMES[wrapped] ?? threeDigits(wrapped)) : null;
    return { offset: mark - degrees, label };
  });
};
