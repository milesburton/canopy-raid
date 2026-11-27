import { descendHint } from "../sim/heli.ts";
import { distance } from "../sim/math.ts";
import { objectives } from "../sim/mission.ts";
import { ALTITUDE, HELI, WEAPONS } from "../sim/rules.ts";
import type { GameEvent, State, Vec } from "../sim/types.ts";
import { drawMap, objectiveTargets } from "./map.ts";

export const element = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
};

const nearestTo = (from: Vec, points: readonly Vec[]): Vec | undefined =>
  [...points].sort((a, b) => distance(from, a) - distance(from, b))[0];

export const createHud = () => {
  const minimap = element<HTMLCanvasElement>("minimap");
  const bigMap = element<HTMLCanvasElement>("big-map");
  let messageUntil = 0;
  let mapDrawn = 0;

  const bar = (name: string, value: number, max: number, warns = true) => {
    const row = element(name);
    const share = value / max;
    row.querySelector<HTMLElement>("i")?.style.setProperty("width", `${share * 100}%`);
    row.classList.toggle("low", warns && share < 0.25);
    const label = row.querySelector("b");
    if (label) label.textContent = String(Math.ceil(value));
  };

  return {
    reset: () => {
      messageUntil = 0;
      element("message").textContent = "";
    },
    /** Shows any announcements made during one game step. */
    notify: (events: readonly GameEvent[]) => {
      for (const event of events) {
        if (event.type !== "message") continue;
        element("message").textContent = event.text;
        messageUntil = performance.now() + 3000;
      }
    },
    update: (state: State, mapOpen: boolean) => {
      const { heli } = state;
      bar("height", heli.altitude, ALTITUDE.max, false);
      bar("armour", heli.armour, HELI.armour);
      bar("fuel", heli.fuel, HELI.fuel);
      bar("cannon", heli.ammo.cannon, WEAPONS.cannon.ammo);
      bar("rocket", heli.ammo.rocket, WEAPONS.rocket.ammo);
      bar("missile", heli.ammo.missile, WEAPONS.missile.ammo);
      element("seats").textContent = `Aboard ${heli.passengers}/${HELI.seats}`;
      element("lives").textContent = `Aircraft ${state.lives}`;
      element("score").textContent = `Score ${state.score}`;

      const list = objectives(state);
      const current = list.find((o) => !o.done);
      element("objective").textContent = current?.text ?? "Mission complete";
      element("objective-list").replaceChildren(
        ...list.map((o) => {
          const item = document.createElement("li");
          item.textContent = o.text;
          item.className = o.done ? "done" : o === current ? "current" : "";
          return item;
        }),
      );

      // Screen "up" is the world direction (1, 1).
      const goal = nearestTo(heli.pos, objectiveTargets(state));
      if (goal) {
        const dx = goal.x - heli.pos.x;
        const dz = goal.z - heli.pos.z;
        const turn = Math.atan2(dz - dx, dx + dz);
        element("arrow").style.transform = `rotate(${turn}rad)`;
        element("range").textContent = `${Math.round(distance(heli.pos, goal))} m`;
      }

      const now = performance.now();
      if (now > messageUntil) {
        const warning =
          heli.fuel < 25 ? "Low fuel" : heli.armour < HELI.armour * 0.25 ? "Armour critical" : "";
        element("message").textContent = warning || (descendHint(state) ?? "");
      }
      if (now - mapDrawn > 100) {
        mapDrawn = now;
        drawMap(minimap, state, false);
        if (mapOpen) drawMap(bigMap, state, true);
      }
    },
  };
};
