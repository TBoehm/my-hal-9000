import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative base so the build works under https://<user>.github.io/<repo>/
  base: "./",
  // Module workers (Piper TTS) keep their dynamic imports as separate chunks.
  worker: { format: "es" },
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: { main: "index.html", sw: "src/sw.ts" },
      // The service worker needs a stable name at the app root so its scope covers the app.
      output: { entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js") },
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Let tests import the stylesheet as text (`?raw`) to check the eye layers are styled.
    css: { include: [/styles\.css/] },
  },
});
