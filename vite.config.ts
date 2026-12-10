import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative base so the build works under https://<user>.github.io/<repo>/
  base: "./",
  build: { target: "es2022", sourcemap: true },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
