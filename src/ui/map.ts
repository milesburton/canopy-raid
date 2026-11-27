import { riverPoints } from "../sim/forest.ts";
import { forward, rightOf } from "../sim/math.ts";
import { BASE, currentObjective, SITES } from "../sim/mission.ts";
import { CAPTIVES_REQUIRED, UNITS, WORLD_HALF } from "../sim/rules.ts";
import type { State, Vec } from "../sim/types.ts";

/** Where the current objective lies, for the marker on the map and the compass. */
export const objectiveTargets = (state: State): readonly Vec[] => {
  const of = (kind: string) => state.units.filter((u) => u.kind === kind).map((u) => u.pos);
  switch (currentObjective(state)?.id) {
    case "radar":
      return of("radar");
    case "rescue": {
      const waiting = state.pickups.filter((p) => p.kind === "captive").map((p) => p.pos);
      const cage = of("cage");
      if (cage.length > 0) return cage;
      return state.heli.passengers + state.delivered >= CAPTIVES_REQUIRED || waiting.length === 0
        ? [BASE]
        : waiting;
    }
    case "command":
      return of("command");
    default:
      return [BASE];
  }
};

const PICKUP_COLOURS = { fuel: "#ffd21f", ammo: "#d8e8c0", armour: "#6fb4ff", captive: "#ff9a2e" };

/** The direction at the top of the screen in the overhead view. */
export const OVERHEAD_UP = Math.PI / 4;

/** Draws the map with the heading `up` at the top, so that it matches what the pilot sees. */
export const drawMap = (
  canvas: HTMLCanvasElement,
  state: State,
  labels: boolean,
  up: number,
): void => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const size = canvas.width;
  // The small map turns with the aircraft, so its corners need room to swing round.
  const scale = size / (WORLD_HALF * 2 * (labels ? 1.06 : Math.SQRT2));
  const across = rightOf(up);
  const along = forward(up);
  const at = (p: Vec): [number, number] => [
    size / 2 + (p.x * across.x + p.z * across.z) * scale,
    size / 2 - (p.x * along.x + p.z * along.z) * scale,
  ];
  const trace = (points: readonly Vec[]) => {
    context.beginPath();
    points.forEach((p, i) => {
      if (i === 0) context.moveTo(...at(p));
      else context.lineTo(...at(p));
    });
  };
  const dot = (p: Vec, radius: number, colour: string) => {
    context.beginPath();
    context.arc(...at(p), radius, 0, Math.PI * 2);
    context.fillStyle = colour;
    context.fill();
  };
  const unit = size / 240;

  context.clearRect(0, 0, size, size);
  const edge = WORLD_HALF;
  trace([
    { x: -edge, z: -edge },
    { x: -edge, z: edge },
    { x: edge, z: edge },
    { x: edge, z: -edge },
  ]);
  context.closePath();
  context.fillStyle = "rgba(20, 30, 24, 0.88)";
  context.fill();
  context.save();
  context.clip();
  trace(riverPoints());
  context.strokeStyle = "#3a6a7c";
  context.lineWidth = 17 * scale;
  context.stroke();
  context.restore();

  dot(BASE, 4 * unit, "#ffffff");
  for (const p of state.pickups) dot(p.pos, 1.8 * unit, PICKUP_COLOURS[p.kind]);
  for (const u of state.units) {
    if (UNITS[u.kind].weapon) dot(u.pos, (u.kind === "rifleman" ? 1.2 : 2.2) * unit, "#ff5640");
    else if (u.kind !== "hut") dot(u.pos, 2.6 * unit, "#ff5cc8");
  }
  const blink = Math.floor(performance.now() / 350) % 2 === 0;
  context.strokeStyle = blink ? "#ffffff" : "#ffd21f";
  context.lineWidth = 1.5 * unit;
  for (const p of objectiveTargets(state)) {
    context.beginPath();
    context.arc(...at(p), 6 * unit, 0, Math.PI * 2);
    context.stroke();
  }
  const { pos, heading } = state.heli;
  const point = (angle: number, reach: number) =>
    at({ x: pos.x + Math.sin(angle) * reach, z: pos.z + Math.cos(angle) * reach });
  const reach = (7 * unit) / scale;
  context.beginPath();
  context.moveTo(...point(heading, reach));
  context.lineTo(...point(heading + 2.5, reach * 0.7));
  context.lineTo(...point(heading - 2.5, reach * 0.7));
  context.closePath();
  context.fillStyle = "#7dffea";
  context.fill();

  if (!labels) return;
  context.font = `${6.5 * unit}px ui-monospace, monospace`;
  context.textAlign = "center";
  context.fillStyle = "#f4f4e8";
  for (const site of SITES) {
    const [x, y] = at(site.pos);
    context.fillText(site.name, x, y - 9 * unit);
  }
};
