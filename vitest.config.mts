import { defineConfig } from "vitest/config";
import fs from "node:fs";
import path from "node:path";

// Load .env.local for DB tests (Next skips .env.local when NODE_ENV=test).
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const __dirname = path.dirname(new URL(import.meta.url).pathname);

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["src/**/*.test.ts"], environment: "node" },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          environment: "node",
          testTimeout: 30000,
          hookTimeout: 60000,
          fileParallelism: false,
        },
      },
    ],
  },
});
