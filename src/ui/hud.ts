import {
  type CameraMode,
  compass,
  feet,
  headingTicks,
  knots,
  threeDigits,
} from "../instruments.ts";
import type { Target } from "../render/view.ts";
import { descendHint } from "../sim/heli.ts";
import { angleDiff, bearing, distance, length } from "../sim/math.ts";
import { objectives } from "../sim/mission.ts";
import { ALTITUDE, HELI, WEAPONS } from "../sim/rules.ts";
import type { GameEvent, State, UnitKind, Vec } from "../sim/types.ts";
import { drawMap, OVERHEAD_UP, objectiveTargets } from "./map.ts";

export const element = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
};

const nearestTo = (from: Vec, points: readonly Vec[]): Vec | undefined =>
  [...points].sort((a, b) => distance(from, a) - distance(from, b))[0];

const TARGET_NAMES: Readonly<Record<UnitKind, string>> = {
  rifleman: "Infantry",
  flak: "AA gun",
  sam: "SAM site",
  truck: "Gun truck",
  radar: "Radar",
  command: "Command post",
  cage: "Compound",
  hut: "Structure",
};

const VIEW_NAMES: Readonly<Record<CameraMode, string>> = {
  chase: "Chase",
  cockpit: "Cockpit",
  overhead: "Overhead",
};

/** Pixels per degree on the heading tape. */
const DEGREE = 5;

export const createHud = () => {
  const minimap = element<HTMLCanvasElement>("minimap");
  const bigMap = element<HTMLCanvasElement>("big-map");
  let messageUntil = 0;
  let mapDrawn = 0;
  let taped = -1;
  let listed = "";

  const bar = (name: string, value: number, max: number) => {
    const row = element(name);
    const share = value / max;
    row.querySelector<HTMLElement>("i")?.style.setProperty("width", `${share * 100}%`);
    row.classList.toggle("low", share < 0.25);
    const label = row.querySelector("b");
    if (label) label.textContent = String(Math.ceil(value));
  };

  const text = (id: string, value: string) => {
    const found = element(id);
    if (found.textContent !== value) found.textContent = value;
  };

  const tape = (degrees: number) => {
    if (degrees === taped) return;
    taped = degrees;
    text("heading", threeDigits(degrees));
    element("tape").replaceChildren(
      ...headingTicks(degrees, 40).map(({ offset, label }) => {
        const mark = document.createElement("span");
        mark.className = "tick";
        mark.style.left = `calc(50% + ${offset * DEGREE}px)`;
        mark.textContent = label ?? "";
        return mark;
      }),
    );
  };

  const flight = (state: State) => {
    const { altitude, vel, selected, heading } = state.heli;
    tape(compass(heading));
    text("speed", String(knots(length(vel))));
    text("altitude", String(feet(altitude)));
    text("selected", `SEL ${feet(selected)}`);
    text(
      "cover",
      altitude > ALTITUDE.gunCeiling
        ? "Above small arms"
        : altitude < ALTITUDE.samFloor
          ? "Below missile lock"
          : "",
    );
  };

  const lock = (target: Target | null) => {
    const box = element("target");
    box.hidden = target === null;
    if (!target) return;
    box.style.transform = `translate(${target.x}px, ${target.y}px)`;
    text("target-name", `${TARGET_NAMES[target.kind]} ${Math.round(target.range)} m`);
  };

  return {
    reset: () => {
      messageUntil = 0;
      element("message").textContent = "";
    },
    /** Shows any announcements made during one simulation step. */
    notify: (events: readonly GameEvent[]) => {
      for (const event of events) {
        if (event.type !== "message") continue;
        element("message").textContent = event.text;
        messageUntil = performance.now() + 3000;
      }
    },
    update: (state: State, mapOpen: boolean, mode: CameraMode, target: Target | null) => {
      const { heli } = state;
      flight(state);
      lock(target);
      bar("armour", heli.armour, HELI.armour);
      bar("fuel", heli.fuel, HELI.fuel);
      bar("cannon", heli.ammo.cannon, WEAPONS.cannon.ammo);
      bar("rocket", heli.ammo.rocket, WEAPONS.rocket.ammo);
      bar("missile", heli.ammo.missile, WEAPONS.missile.ammo);
      text("seats", `Aboard ${heli.passengers}/${HELI.seats}`);
      text("lives", `Airframes ${state.lives}`);
      text("camera", `View: ${VIEW_NAMES[mode]} (C) · Menu (Esc)`);

      const list = objectives(state);
      const current = list.find((o) => !o.done);
      text("objective", current?.text ?? "Mission complete");
      // Rebuilt only when an objective changes, not every frame.
      const summary = list.map((o) => `${o.done ? 1 : 0}${o.text}`).join("|");
      if (summary !== listed) {
        listed = summary;
        element("objective-list").replaceChildren(
          ...list.map((o) => {
            const item = document.createElement("li");
            item.textContent = o.text;
            item.className = o.done ? "done" : o === current ? "current" : "";
            return item;
          }),
        );
      }

      const up = mode === "overhead" ? OVERHEAD_UP : heli.heading;
      const goal = nearestTo(heli.pos, objectiveTargets(state));
      if (goal) {
        const to = bearing(heli.pos, goal);
        element("arrow").style.transform = `rotate(${-angleDiff(up, to)}rad)`;
        text("range", `BRG ${threeDigits(compass(to))}  ${Math.round(distance(heli.pos, goal))} m`);
      }

      const now = performance.now();
      if (now > messageUntil) {
        const warning =
          heli.fuel < 25 ? "Low fuel" : heli.armour < HELI.armour * 0.25 ? "Damage critical" : "";
        text("message", warning || (descendHint(state) ?? ""));
      }
      if (now - mapDrawn > 100) {
        mapDrawn = now;
        drawMap(minimap, state, false, up);
        if (mapOpen) drawMap(bigMap, state, true, 0);
      }
    },
  };
};
