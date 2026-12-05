import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// base "./" so the built app works from GitHub Pages or any sub-folder.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    // three.js (the 3D car) is ~600 kB but loads lazily after the first screen, so it doesn't slow startup.
    chunkSizeWarningLimit: 700,
  },
  test: {
    environment: "node",
  },
});
