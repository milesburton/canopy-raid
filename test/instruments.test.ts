import { describe, expect, it } from "vitest";
import { compass, feet, headingTicks, knots, nextCamera, threeDigits } from "../src/instruments.ts";

describe("instruments", () => {
  it("reads speed in knots and height in feet", () => {
    expect(knots(28)).toBe(54);
    expect(feet(10)).toBe(33);
    expect(feet(24)).toBe(79);
  });

  it("reads heading clockwise from north", () => {
    expect(compass(0)).toBe(0);
    expect(compass(-Math.PI / 2)).toBe(90);
    expect(compass(Math.PI / 4)).toBe(315);
    expect(compass(-4 * Math.PI)).toBe(0);
    expect(threeDigits(7)).toBe("007");
  });

  it("marks the heading tape every five degrees, across north", () => {
    const ticks = headingTicks(2, 15);
    expect(ticks.map((t) => t.offset)).toEqual([-12, -7, -2, 3, 8, 13]);
    expect(ticks.find((t) => t.offset === -2)?.label).toBe("N");
    expect(headingTicks(60, 5).map((t) => t.label)).toEqual([null, "060", null]);
  });

  it("cycles through the views", () => {
    expect(nextCamera("chase")).toBe("cockpit");
    expect(nextCamera("cockpit")).toBe("overhead");
    expect(nextCamera("overhead")).toBe("chase");
  });
});
