import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: "src",
  base: "./",
  publicDir: "generated/public",
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "game-input?raw":
        fileURLToPath(
          new URL("./src/generated/retro-data.txt", import.meta.url),
        ) + "?raw",
    },
  },
  plugins: [
    react({ compiler: true }),
    tailwindcss(),
    {
      name: "web-size-budget",
      writeBundle(_, bundle) {
        // Ratings are copied from publicDir separately and loaded on demand.
        let bytes = 0;
        for (const file of Object.values(bundle)) {
          bytes += Buffer.byteLength(
            file.type === "chunk" ? file.code : file.source,
          );
        }
        if (bytes > 1024 * 1024)
          this.error(
            "Web assets exceed 1 MiB. Keep large datasets in ratings/.",
          );
      },
    },
  ],
  build: {
    outDir: "../../../dist",
    emptyOutDir: true,
  },
});
