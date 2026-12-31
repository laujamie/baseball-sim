import { readFileSync } from "node:fs";
import { parseGameData } from "@eras/data";

// Parse a private copy per test file. Real-data tests always use the importer.
const path = process.env.ERAS_DATA === "fake" && process.env.ERAS_TEST_DATA;
export const data = path
  ? parseGameData(readFileSync(path, "utf8"))
  : (await import("@eras/data/windows")).gameData();
