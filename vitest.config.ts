import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    dedupe: ["convex"],
  },
  test: {
    environment: "edge-runtime",
    include: [
      "convex/**/*.test.ts",
      "lib/**/*.test.ts",
      "middleware/**/*.test.ts",
    ],
    server: {
      deps: {
        inline: ["convex-test", "convex"],
      },
    },
  },
});
