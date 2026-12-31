import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { DecadeFile } from "./source-files.ts";
import type { SeasonLine } from "../ratings/inputs.ts";
import type { Batter } from "@eras/engine";

export const coverageFile = new URL("./box-scores.json.gz", import.meta.url);

// The published release has aggregate counts but no game-level reporting
// information. Index by row only after verifying the full ordered roster.
function signature(input: DecadeFile) {
  return createHash("sha256")
    .update(
      JSON.stringify(
        input.history.map((r) => [r.year, r.team, r.id, r.role, r.pa]),
      ),
    )
    .digest("hex");
}

export function extractCoverage(input: DecadeFile) {
  const rows: Record<number, [number, SeasonLine["coverage"]?]> = {};
  const runners: Record<
    number,
    Omit<Batter["tendencies"], "catcher" | "speed" | "range">
  > = {};
  for (const [i, r] of input.history.entries()) {
    if (r.trackedStrikeoutPA !== r.pa || r.coverage)
      rows[i] = [r.trackedStrikeoutPA!, r.coverage];
    if (r.role === "bat") {
      const { stolen, attempts, stealOdds, steal, bunt } = r.tendencies;
      runners[r.id] = { stolen, attempts, stealOdds, steal, bunt };
    }
  }
  const incomplete: Record<string, string[]> = {};
  for (const [key, line] of Object.entries(input.scorebook))
    if (line.incomplete) incomplete[key] = line.incomplete;
  return {
    signature: signature(input),
    annual: input.annual,
    rows,
    runners,
    incomplete,
  };
}

let supplement: Record<number, ReturnType<typeof extractCoverage>> | undefined;
export function restoreCoverage(input: DecadeFile, decade: number) {
  if (
    decade >= 1960 ||
    process.env.ERAS_DATA === "fake" ||
    Object.values(input.annual)[0].flyPA !== undefined
  )
    return;
  supplement ??= JSON.parse(gunzipSync(readFileSync(coverageFile)).toString());
  const data = supplement![decade];
  if (signature(input) !== data.signature)
    throw Error(
      "Unrecognized historical data. Run pnpm data:fetch or pnpm data:retro.",
    );
  input.annual = data.annual;
  for (const [i, r] of input.history.entries()) {
    const [tracked, coverage] = data.rows[i] ?? [r.pa];
    r.trackedStrikeoutPA = tracked;
    if (coverage) r.coverage = coverage;
  }
  for (const r of [...input.cards, ...input.history])
    if (r.role === "bat") Object.assign(r.tendencies, data.runners[r.id]);
  for (const [key, fields] of Object.entries(data.incomplete))
    input.scorebook[key].incomplete = fields;
}
