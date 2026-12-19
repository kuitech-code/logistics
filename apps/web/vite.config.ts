import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/logistics/",
  server: {
    port: 5173,
  },
});
