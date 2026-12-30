import { readFileSync } from "node:fs";
import type { SourceFile, SourceName } from "./source-files.ts";

// Tests set ERAS_DATA=fake to run on generated leagues instead of the import.
const fake =
  process.env.ERAS_DATA === "fake"
    ? (await import("./fake.ts")).fakeSources()
    : undefined;

/** Read a file written by the Retrosheet import. */
export function readSource<Name extends SourceName>(
  name: Name,
): SourceFile<Name> {
  if (fake) {
    if (!(name in fake)) throw Error("Missing fake data for " + name);
    return fake[name] as SourceFile<Name>;
  }
  return JSON.parse(
    readFileSync(
      new URL(`../../../../data/retrosheet/${name}.json`, import.meta.url),
      "utf8",
    ),
  );
}
