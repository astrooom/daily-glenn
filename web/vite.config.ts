import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the site at /daily-glenn/. Hash routing, so no server rewrites are needed.
export default defineConfig({
  base: process.env.DG_BASE ?? "/daily-glenn/",
  plugins: [react()],
  test: { environment: "jsdom", include: ["src/**/*.test.ts", "src/**/*.test.tsx"] },
});
