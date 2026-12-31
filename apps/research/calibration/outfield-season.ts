import {
  getOrAdd,
  openArchive,
  readPlays,
  selectColumns,
} from "@eras/data/import";

const play = selectColumns(
  "gid event gametype pa bip bunt single double triple hr",
  "pitcher bathand f7 f8 f9",
);
export const outfieldPositions = ["LF", "CF", "RF"] as const;
const fielders = [play.f7, play.f8, play.f9];

export type OutfieldRecord = { fielder: string; balls: number; outs: number };
/**
 * Balls in play with each outfielder behind the same pitcher, facing batters
 * from the same side.
 */
export type OutfieldGroup = {
  pitcher: string;
  position: (typeof outfieldPositions)[number];
  records: OutfieldRecord[];
};

export async function readOutfieldSeason(
  year: number,
): Promise<OutfieldGroup[]> {
  const groups = new Map<
    string,
    OutfieldGroup & { byFielder: Map<string, OutfieldRecord> }
  >();
  const archive = await openArchive(year);
  for (const row of await readPlays(archive, year, play)) {
    if (!row.equals(play.gametype, "regular") || !row.isSet(play.pa)) continue;
    if (row.isSet(play.hr) || row.isSet(play.bunt)) continue;
    const hit =
      row.isSet(play.single) ||
      row.isSet(play.double) ||
      row.isSet(play.triple);
    if (!hit && !row.isSet(play.bip)) continue;
    const pitcher = row.text(play.pitcher);
    for (const [i, position] of outfieldPositions.entries()) {
      const fielder = row.text(fielders[i]);
      if (!fielder) continue;
      const key = [pitcher, row.text(play.bathand), position].join("/");
      const group = getOrAdd(groups, key, () => ({
        pitcher,
        position,
        records: [],
        byFielder: new Map(),
      }));
      const record = getOrAdd(group.byFielder, fielder, () => {
        const added = { fielder, balls: 0, outs: 0 };
        group.records.push(added);
        return added;
      });
      record.balls++;
      record.outs += Number(!hit);
    }
  }
  return Array.from(groups.values(), ({ pitcher, position, records }) => ({
    pitcher,
    position,
    records,
  }));
}
