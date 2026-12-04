import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// base "./" so the built app works from GitHub Pages or any sub-folder.
export default defineConfig({
  base: "./",
  plugins: [react()],
  test: {
    environment: "node",
  },
});
