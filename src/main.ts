import "./style.css";
import { createAudio } from "./audio.ts";
import { isGameKey, isShortcut, readInput } from "./input.ts";
import { CAMERAS, nextCamera } from "./instruments.ts";
import { createView } from "./render/view.ts";
import { cycle, DETAILS, parseSettings, type Settings } from "./settings.ts";
import { autopilot } from "./sim/autopilot.ts";
import { newGame } from "./sim/mission.ts";
import { step } from "./sim/step.ts";
import type { State } from "./sim/types.ts";
import { createHud, element } from "./ui/hud.ts";
import { createMenu, fillControls, type MenuAction, type SettingName } from "./ui/menu.ts";

type Mode = "title" | "play" | "paused" | "map" | "end";

const STEP = 1 / 60;
const query = new URLSearchParams(window.location.search);
/** `?demo` lets the computer fly; `?demo&speed=8` fast-forwards it. */
const demo = query.has("demo");
const speed = demo ? Math.min(20, Math.max(1, Number(query.get("speed")) || 1)) : 1;

const SETTINGS_KEY = "canopy-raid.settings";
const loadSettings = (): Settings => {
  try {
    return parseSettings(window.localStorage.getItem(SETTINGS_KEY));
  } catch {
    return parseSettings(null);
  }
};
let settings = loadSettings();
/** `?view=cockpit` or `?view=overhead` chooses the camera to start with. */
const asked = CAMERAS.find((c) => c === query.get("view"));
if (asked) settings = { ...settings, camera: asked };

const view = createView(element<HTMLCanvasElement>("view"));
const hud = createHud();
const audio = createAudio();
const pressed = new Set<string>();

/** In development, `?from=x,z,degrees` starts the aircraft elsewhere, for checking scenery. */
const placed = (game: State): State => {
  const [x, z, degrees] = (query.get("from") ?? "").split(",").map(Number);
  if (!import.meta.env.DEV || x === undefined || z === undefined || Number.isNaN(x + z)) {
    return game;
  }
  const heading = (-(degrees || 0) * Math.PI) / 180;
  return { ...game, heli: { ...game.heli, pos: { x, z }, heading } };
};
const fresh = () => placed(newGame(Date.now() % 100000));

let state = fresh();
let mode: Mode = demo ? "play" : "title";

const show = (next: Mode) => {
  mode = next;
  document.body.dataset.mode = next;
  audio.rotor(next === "play");
  if (next === "paused") menu.open();
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};

const restart = () => {
  state = fresh();
  view.reset();
  hud.reset();
  pressed.clear();
  show("play");
};

const apply = (next: Settings) => {
  settings = next;
  audio.setMuted(next.muted);
  view.setDetail(next.detail);
  menu.show(next);
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Settings simply last for this visit when storage is unavailable.
  }
};

const act = (action: MenuAction) => {
  if (action === "resume") show("play");
  else if (action === "restart") restart();
  else show("title");
};

const change = (name: SettingName) => {
  if (name === "sound") apply({ ...settings, muted: !settings.muted });
  else if (name === "camera") apply({ ...settings, camera: nextCamera(settings.camera) });
  else apply({ ...settings, detail: cycle(DETAILS, settings.detail) });
};

const menu = createMenu(element("paused"), act, change);
fillControls();

const ending = () => {
  const won = state.status === "won";
  element("end-title").textContent = won ? "Mission complete" : "Mission failed";
  const minutes = Math.floor(state.time / 60);
  const seconds = String(Math.floor(state.time % 60)).padStart(2, "0");
  const outcome = won ? "The captives are home." : "No aircraft left.";
  element("end-text").textContent =
    `${outcome} Flight time ${minutes}:${seconds}. Captives recovered ${state.delivered}. ` +
    `Airframes remaining ${state.lives}.`;
  show("end");
};

/** Keys inside the pause menu: up and down choose, Enter or Space selects. */
const menuKey = (code: string): boolean => {
  if (code === "ArrowUp" || code === "KeyW") menu.move(-1);
  else if (code === "ArrowDown" || code === "KeyS") menu.move(1);
  else if (code === "Enter" || code === "Space") menu.choose();
  else return false;
  return true;
};

window.addEventListener("keydown", (event) => {
  // Enter and Space are handled here, so a focused button must not also act on them.
  if (isGameKey(event.code) || event.code === "Enter" || event.code === "Space") {
    event.preventDefault();
  }
  audio.start();
  if (mode === "paused" && menuKey(event.code)) return;
  if (event.repeat) return;
  if (isShortcut("mute", event.code)) apply({ ...settings, muted: !settings.muted });
  if (isShortcut("camera", event.code)) apply({ ...settings, camera: nextCamera(settings.camera) });
  if ((mode === "title" || mode === "end") && event.code === "Enter") restart();
  else if (isShortcut("map", event.code) && (mode === "play" || mode === "map")) {
    show(mode === "map" ? "play" : "map");
  } else if (
    isShortcut("menu", event.code) &&
    (mode === "play" || mode === "paused" || mode === "map")
  ) {
    show(mode === "play" ? "paused" : "play");
  }
  pressed.add(event.code);
  audio.rotor(mode === "play");
});
window.addEventListener("keyup", (event) => pressed.delete(event.code));
window.addEventListener("blur", () => {
  pressed.clear();
  if (mode === "play" && !demo) show("paused");
});
window.addEventListener("resize", view.resize);

let last = performance.now();
let owed = 0;
const frame = (now: number) => {
  // A long gap (hidden tab) must not turn into a burst of catch-up steps.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (mode === "play") {
    owed += dt * speed;
    while (owed >= STEP) {
      owed -= STEP;
      state = step(state, demo ? autopilot(state) : readInput(pressed), STEP);
      view.effects(state);
      audio.play(state.events);
      hud.notify(state.events);
      if (state.status === "won" || state.status === "lost") {
        ending();
        break;
      }
    }
  }
  const { camera } = settings;
  const sight = view.render(state, mode === "paused" || mode === "map" ? 0 : dt, camera);
  hud.update(state, mode === "map", camera, sight.target);
  audio.traffic(sight.traffic, mode === "play");
  document.body.dataset.camera = camera;
  document.body.dataset.status = state.status;
  requestAnimationFrame(frame);
};

view.resize();
apply(settings);
show(mode);
requestAnimationFrame(frame);
