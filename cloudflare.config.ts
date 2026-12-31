import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "baseball-eras",
    compatibilityDate: "2026-12-01",
  },
});
