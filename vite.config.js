import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  publicDir: "public",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    minify: "esbuild"
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true
  },
  optimizeDeps: {
    include: ["three", "@dimforge/rapier3d-compat"]
  }
});
