import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: "src",
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "game-input?raw":
        fileURLToPath(
          new URL("./src/generated/retro-data.txt", import.meta.url),
        ) + "?raw",
    },
  },
  plugins: [react({ compiler: true }), tailwindcss(), viteSingleFile()],
  build: {
    outDir: "../../../dist",
    emptyOutDir: true,
  },
});
