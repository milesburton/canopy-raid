import { expect, type Page, test } from "@playwright/test";

const collectErrors = (page: Page): string[] => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
};

test("takes off, flies, uses ammunition and opens the map", async ({ page }) => {
  // Test machines have no graphics card, so every frame is slow.
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "CANOPY RAID" })).toBeVisible();
  await page.screenshot({ path: "test-results/title.png" });
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-mode", "play");
  const range = page.locator("#range");
  const before = await range.textContent();
  await page.keyboard.down("KeyW");
  await page.keyboard.down("Space");
  await expect(range).not.toHaveText(before ?? "");
  await expect(page.locator("#cannon b")).not.toHaveText("1100");
  await page.keyboard.up("KeyW");
  await page.keyboard.up("Space");
  await page.screenshot({ path: "test-results/flying.png" });
  // Height reads in feet.
  await expect(page.locator("#altitude")).toHaveText("33");
  await page.keyboard.down("KeyR");
  await expect(page.locator("#altitude")).toHaveText("79", { timeout: 90_000 });
  await page.screenshot({ path: "test-results/high.png" });
  await page.keyboard.up("KeyR");
  for (const view of ["cockpit", "overhead", "chase"]) {
    await page.keyboard.press("KeyC");
    await expect(page.locator("body")).toHaveAttribute("data-camera", view, { timeout: 30_000 });
    await page.screenshot({ path: `test-results/${view}.png` });
  }
  await page.keyboard.press("KeyM");
  await expect(page.getByRole("heading", { name: "Mission map" })).toBeVisible();
  await page.screenshot({ path: "test-results/map.png" });
  await page.keyboard.press("KeyM");
  await expect(page.locator("body")).toHaveAttribute("data-mode", "play");
  expect(errors).toEqual([]);
});

test("the demo pilot completes the mission in the browser", async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await page.goto("/?demo&speed=12");
  await expect(page.locator("#objective")).toContainText("captives", { timeout: 180_000 });
  await page.screenshot({ path: "test-results/rescue.png" });
  await expect(page.getByRole("heading", { name: "Mission complete" })).toBeVisible({
    timeout: 180_000,
  });
  await page.screenshot({ path: "test-results/complete.png" });
  expect(errors).toEqual([]);
});
