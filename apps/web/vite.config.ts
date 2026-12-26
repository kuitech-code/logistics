import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const envDirectory = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, envDirectory, "VITE_");

  return {
    plugins: [react()],
    base: "/logistics/",
    publicDir: "public",
    envDir: envDirectory,
    server: {
      port: 5173,
      proxy: {
        "/api": {
          target: environment.VITE_API_URL || "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
  };
});
