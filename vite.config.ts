import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { vendorChunkOutput } from "./vite.chunking.ts";

// The debut page never fetches the old studio URDF, museum gallery, or the
// retired teaching-hand GLB. They stay in the repo for probes and tests.
function omitUnreferencedPublicModels() {
  return {
    name: "omit-unreferenced-public-models",
    apply: "build" as const,
    closeBundle() {
      for (const dir of ["models/wuji", "models/museum", "models/teaching-hand"]) {
        rmSync(resolve("dist", dir), { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), omitUnreferencedPublicModels()],
  test: {
    include: ["src/**/*.test.ts"],
    exclude: ["**/node_modules/**", "**/._*"],
    // Geometry suites each load the measured paths and execute many FK checks.
    // Bound concurrency instead of weakening per-test timeouts under contention.
    maxWorkers: 2,
  },
  server: { watch: { ignored: ["**/._*"] } },
  optimizeDeps: { include: ["cubejs"] },
  build: {
    commonjsOptions: { include: [/vendor\/cubejs/, /node_modules/] },
    rolldownOptions: { output: vendorChunkOutput },
  },
});
