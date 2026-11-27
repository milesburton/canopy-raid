import { describe, expect, it } from "vitest";
import { isGameKey, readInput } from "../src/input.ts";
import { idle } from "./helpers.ts";

describe("keyboard", () => {
  it("is idle with nothing held", () => {
    expect(readInput(new Set())).toEqual(idle);
  });

  it("maps movement and weapons", () => {
    const input = readInput(new Set(["ArrowUp", "KeyA", "KeyE", "KeyR", "Space", "KeyX"]));
    expect(input).toEqual({
      thrust: 1,
      turn: -1,
      strafe: 1,
      climb: 1,
      cannon: true,
      rocket: false,
      missile: true,
    });
  });

  it("cancels opposite keys", () => {
    expect(readInput(new Set(["KeyW", "KeyS"])).thrust).toBe(0);
    expect(readInput(new Set(["PageDown"])).climb).toBe(-1);
  });

  it("knows which keys it uses", () => {
    expect(isGameKey("Space")).toBe(true);
    expect(isGameKey("F5")).toBe(false);
  });
});
