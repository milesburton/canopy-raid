import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  test: {
    include: ["test/**/*.test.ts"],
    coverage: {
      include: ["src/**/*.ts"],
      // Browser, WebGL and audio wiring is covered by the Playwright test instead.
      exclude: ["src/main.ts", "src/audio.ts", "src/render/**", "src/ui/**"],
      thresholds: { lines: 90, branches: 80, functions: 90, statements: 90 },
    },
  },
});
