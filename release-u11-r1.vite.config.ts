import { defineConfig } from "vite";
import base from "./exhibition-u11-r1.vite.config.ts";

export default defineConfig({
  ...base,
  envDir: false,
  build: {
    ...base.build,
    outDir:
      process.env.AXIS_RELEASE_BUILD_DIR ??
      "output/axis-netlify-u11-release-r1/build",
    sourcemap: false,
    copyPublicDir: false,
  },
});
