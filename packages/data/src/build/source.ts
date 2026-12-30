import { readFileSync } from "node:fs";
import type { SourceFile, SourceName } from "./source-files.ts";

const usesGeneratedLeagues = process.env.ERAS_DATA === "fake";
const fake = usesGeneratedLeagues
  ? (await import("./fake.ts")).fakeSources()
  : undefined;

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
