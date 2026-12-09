import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const exhibitionRoutes: Plugin = {
  name: "axis-u11-exhibition-routes",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const path = req.url?.split("?")[0] ?? "";
      const page =
        path === "/" ||
        path === "/index.html" ||
        path === "/library" ||
        path.startsWith("/library/") ||
        path === "/solve" ||
        path.startsWith("/solve/") ||
        path === "/learn" ||
        path.startsWith("/learn/") ||
        path === "/studio" ||
        path.startsWith("/studio/") ||
        path === "/help" ||
        path.startsWith("/help/");
      if (page) req.url = "/exhibition-u11-r1/index.html";
      next();
    });
  },
};

export default defineConfig({
  plugins: [react(), exhibitionRoutes],
  publicDir: "public",
  server: {
    host: "0.0.0.0",
    port: 3422,
    strictPort: true,
    watch: { ignored: ["**/._*"] },
  },
  build: {
    outDir: "output/axis-netlify-u11-release-r1/build",
    copyPublicDir: false,
    sourcemap: false,
    rollupOptions: {
      input: { exhibition: resolve("exhibition-u11-r1/index.html") },
    },
    commonjsOptions: { include: [/vendor\/cubejs/, /node_modules/] },
  },
  optimizeDeps: { include: ["cubejs"] },
});
