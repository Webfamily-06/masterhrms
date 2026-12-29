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
    include: ["src/tests/cb*.test.{ts,tsx}"],
    environment: "node",
    globals: false,
  },
});
