import { writeFileSync } from "node:fs";
import type { SourceFile, SourceName } from "../build/source-files.ts";
import { dataDirectory } from "./archives.ts";

export function writeSource<Name extends SourceName>(
  name: Name,
  contents: SourceFile<Name>,
) {
  writeFileSync(
    new URL(name + ".json", dataDirectory),
    JSON.stringify(contents),
  );
}
