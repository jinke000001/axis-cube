import { defineConfig } from "vite";
import { resolve } from "node:path";
import base from "./exhibition.vite.config.ts";
import { vendorChunkOutput } from "./vite.chunking.ts";

export default defineConfig({
  ...base,
  envDir: false,
  build: {
    ...base.build,
    outDir: process.env.AXIS_RELEASE_BUILD_DIR ?? "output/axis-netlify-u9-release-r1/build",
    sourcemap: false,
    copyPublicDir: false,
    rolldownOptions: {
      input: { exhibition: resolve("exhibition-u9-r1/index.html") },
      output: vendorChunkOutput,
    },
  },
});
