import "./style.css";
import { createAudio } from "./audio.ts";
import { isGameKey, readInput } from "./input.ts";
import { CAMERAS, type CameraMode, nextCamera } from "./instruments.ts";
import { createView } from "./render/view.ts";
import { autopilot } from "./sim/autopilot.ts";
import { newGame } from "./sim/mission.ts";
import { step } from "./sim/step.ts";
import { createHud, element } from "./ui/hud.ts";

type Mode = "title" | "play" | "paused" | "map" | "end";

const STEP = 1 / 60;
const query = new URLSearchParams(window.location.search);
/** `?demo` lets the computer fly; `?demo&speed=8` fast-forwards it. */
const demo = query.has("demo");
const speed = demo ? Math.min(20, Math.max(1, Number(query.get("speed")) || 1)) : 1;

/** `?view=cockpit` or `?view=overhead` chooses the camera to start with. */
let camera: CameraMode = CAMERAS.find((c) => c === query.get("view")) ?? "chase";

const view = createView(element<HTMLCanvasElement>("view"));
const hud = createHud();
const audio = createAudio();
const pressed = new Set<string>();

let state = newGame(Date.now() % 100000);
let mode: Mode = demo ? "play" : "title";

const show = (next: Mode) => {
  mode = next;
  document.body.dataset.mode = next;
  audio.rotor(next === "play");
};

const restart = () => {
  state = newGame(Date.now() % 100000);
  view.reset();
  hud.reset();
  pressed.clear();
  show("play");
};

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

window.addEventListener("keydown", (event) => {
  if (isGameKey(event.code) || event.code === "Enter") event.preventDefault();
  audio.start();
  if (event.repeat) return;
  if (event.code === "KeyN") audio.toggleMute();
  if (event.code === "KeyC") camera = nextCamera(camera);
  if (mode === "title" && event.code === "Enter") restart();
  else if (mode === "end" && event.code === "Enter") restart();
  else if (event.code === "KeyM" && (mode === "play" || mode === "map")) {
    show(mode === "map" ? "play" : "map");
  } else if (
    (event.code === "KeyP" || event.code === "Escape") &&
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
  const sight = view.render(state, mode === "paused" || mode === "map" ? 0 : dt, camera);
  hud.update(state, mode === "map", camera, sight.target);
  audio.traffic(sight.traffic, mode === "play");
  document.body.dataset.camera = camera;
  document.body.dataset.status = state.status;
  requestAnimationFrame(frame);
};

view.resize();
show(mode);
requestAnimationFrame(frame);
