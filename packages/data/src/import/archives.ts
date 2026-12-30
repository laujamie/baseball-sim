import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { buffer } from "node:stream/consumers";
import { type Entry, fromBufferPromise } from "yauzl";

export const dataDirectory = new URL(
  "../../../../data/retrosheet/",
  import.meta.url,
);
export type ArchiveName =
  | number
  | "biodata"
  | "batting"
  | "pitching"
  | "teamstats";

export type Archive = {
  has(filename: string): boolean;
  read(filename: string): Promise<Buffer>;
};

const digests = new Map(
  readFileSync(new URL("retrosheet.sha256", import.meta.url), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [digest, filename] = line.split(/\s+/);
      return [filename, digest];
    }),
);

export function archivePath(name: ArchiveName) {
  return new URL(name + ".zip", dataDirectory);
}

/** Compare an archive with the SHA-256 manifest. */
export function verifyArchive(name: ArchiveName, contents: Buffer) {
  const expected = digests.get(name + ".zip");
  const actual = createHash("sha256").update(contents).digest("hex");
  if (actual !== expected)
    throw Error(
      `${name} Retrosheet archive changed or is corrupt. Expected ${expected}, got ${actual}. Check the source before updating retrosheet.sha256.`,
    );
}

/** Open a downloaded archive after verifying it. */
export async function openArchive(name: ArchiveName): Promise<Archive> {
  const path = archivePath(name);
  if (!existsSync(path))
    throw Error(`Missing ${name}.zip. Run pnpm data:retro.`);
  const contents = readFileSync(path);
  verifyArchive(name, contents);
  const zip = await fromBufferPromise(contents, {
    lazyEntries: true,
    autoClose: false,
  });
  const entries = new Map<string, Entry>();
  for await (const entry of zip.eachEntry()) entries.set(entry.fileName, entry);
  return {
    has: (filename) => entries.has(filename),
    async read(filename) {
      const entry = entries.get(filename);
      if (!entry) throw Error(`Missing ${filename} in ${name}.zip`);
      return buffer(await zip.openReadStreamPromise(entry));
    },
  };
}
