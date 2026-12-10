import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  build: { target: "es2023" },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
