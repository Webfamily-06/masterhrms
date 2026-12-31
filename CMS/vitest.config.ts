import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@/src": path.resolve(__dirname, "src"),
      "@": path.resolve(__dirname, "src"),
    },
  },
  esbuild: {
    jsx: "automatic",
  },
  test: {
    include: [
      "src/tests/cb*.test.{ts,tsx}",
      "src/tests/mapcn-*.test.{ts,tsx}",
      "src/tests/trophy-*.test.{ts,tsx}",
      "src/tests/coss-*.test.{ts,tsx}",
      "src/tests/mobile-topbar-*.test.{ts,tsx}",
      "src/tests/phase1-*.test.{ts,tsx}",
    ],
    environment: "node",
    globals: false,
  },
});
