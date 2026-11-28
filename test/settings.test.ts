import { describe, expect, it } from "vitest";
import { BINDINGS, CONTROLS, keyLabel, SHORTCUTS } from "../src/input.ts";
import { cycle, DEFAULT_SETTINGS, DETAILS, parseSettings } from "../src/settings.ts";

describe("settings", () => {
  it("starts from the defaults when nothing is saved", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("reads back what was saved", () => {
    const saved = { muted: true, camera: "cockpit", detail: "reduced" } as const;
    expect(parseSettings(JSON.stringify(saved))).toEqual(saved);
  });

  it("ignores damaged or unknown values", () => {
    expect(parseSettings("{not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('"text"')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"muted":"yes","camera":"tail","detail":9}')).toEqual(DEFAULT_SETTINGS);
  });

  it("cycles through the choices and wraps round", () => {
    expect(cycle(DETAILS, "auto")).toBe("full");
    expect(cycle(DETAILS, "reduced")).toBe("auto");
  });
});

describe("controls card", () => {
  it("names keys as they are printed on the keyboard", () => {
    expect(keyLabel("KeyW")).toBe("W");
    expect(keyLabel("ArrowUp")).toBe("↑");
    expect(keyLabel("Escape")).toBe("Esc");
    expect(keyLabel("PageDown")).toBe("Page Down");
  });

  it("lists every key the game responds to", () => {
    const card = CONTROLS.map(([keys]) => keys).join(" ");
    for (const code of [...Object.values(BINDINGS), ...Object.values(SHORTCUTS)].flat()) {
      expect(card).toContain(keyLabel(code));
    }
  });
});
