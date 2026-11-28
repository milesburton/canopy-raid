import { CONTROLS } from "../input.ts";
import type { CameraMode } from "../instruments.ts";
import type { Detail, Settings } from "../settings.ts";

export type MenuAction = "resume" | "restart" | "quit";
export type SettingName = "sound" | "camera" | "detail";

const CAMERA_NAMES: Readonly<Record<CameraMode, string>> = {
  chase: "Chase",
  cockpit: "Cockpit",
  overhead: "Overhead",
};
const DETAIL_NAMES: Readonly<Record<Detail, string>> = {
  auto: "Automatic",
  full: "Full",
  reduced: "Reduced",
};

/** Fills every controls card on the page from the key bindings. */
export const fillControls = (): void => {
  for (const list of document.querySelectorAll("dl.controls")) {
    list.replaceChildren(
      ...CONTROLS.flatMap(([keys, does]) => {
        const term = document.createElement("dt");
        term.textContent = keys;
        const description = document.createElement("dd");
        description.textContent = does;
        return [term, description];
      }),
    );
  }
};

/** The pause menu: mission actions, settings and the controls card, by mouse or keyboard. */
export const createMenu = (
  screen: HTMLElement,
  onAction: (action: MenuAction) => void,
  onSetting: (setting: SettingName) => void,
) => {
  const buttons = () => [...screen.querySelectorAll<HTMLButtonElement>("button")];
  const setting = (name: SettingName) =>
    screen.querySelector<HTMLButtonElement>(`[data-setting="${name}"]`);

  screen.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button) return;
    const { action, setting: name } = button.dataset;
    if (action) onAction(action as MenuAction);
    else if (name) onSetting(name as SettingName);
  });

  return {
    open: () => buttons()[0]?.focus(),
    /** Moves the highlight up or down the menu, wrapping round. */
    move: (by: -1 | 1) => {
      const all = buttons();
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(at + by + all.length) % all.length]?.focus();
    },
    /** Presses whichever button is highlighted. */
    choose: () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLButtonElement && screen.contains(focused)) focused.click();
    },
    show: (settings: Settings) => {
      const sound = setting("sound");
      if (sound) sound.textContent = settings.muted ? "Off" : "On";
      const camera = setting("camera");
      if (camera) camera.textContent = CAMERA_NAMES[settings.camera];
      const detail = setting("detail");
      if (detail) detail.textContent = DETAIL_NAMES[settings.detail];
    },
  };
};
