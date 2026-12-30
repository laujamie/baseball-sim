import {
  addTo,
  appearance,
  getOrAdd,
  isFairContact,
  openArchive,
  readPitchedAppearances,
  type CsvRow,
} from "@eras/data/import";

/** A player's decoded plate appearances. */
export type PlayerTotals = ReturnType<typeof emptyTotals>;
/** Fair contact in one season. */
export type Contact = {
  hitter: string;
  pitcher: string;
  leftHandedHitter: boolean;
  leftHandedPitcher: boolean;
  homer: boolean;
  /** A hit other than a home run. */
  hit: boolean;
};
export type ContactSeason = {
  hitters: Map<string, PlayerTotals>;
  pitchers: Map<string, PlayerTotals>;
  contacts: Contact[];
};

export function emptyTotals() {
  return {
    pa: 0,
    /** Appearances with a left-handed hitter. */
    left: 0,
    contact: 0,
    homers: 0,
    hits: 0,
    /** Ground and fly balls on fair contact. */
    groundBalls: 0,
    flyBalls: 0,
    /** Contact to an identifiable side, and contact that was pulled. */
    located: 0,
    pulled: 0,
    B: 0,
    C: 0,
    S: 0,
    F: 0,
    X: 0,
    // Batted outs, including bunts
    ground: 0,
    fly: 0,
    line: 0,
  };
}

/** First location digits on each side of the field. */
const rightSide = "349";
const leftSide = "567";

export async function readContactSeason(year: number): Promise<ContactSeason> {
  const season: ContactSeason = {
    hitters: new Map(),
    pitchers: new Map(),
    contacts: [],
  };
  const archive = await openArchive(year);
  for (const { row, pitches, last } of await readPitchedAppearances(
    archive,
    year,
  )) {
    const hands = readHands(row);
    if (!hands) continue;
    const hitter = row.text(appearance.batter);
    const pitcher = row.text(appearance.pitcher);
    const contact = isFairContact(row, last);
    const line = readAppearance(row, contact, hands.leftHandedHitter);
    for (const { pitch } of pitches) if (pitch !== "H") line[pitch]++;
    addTo(getOrAdd(season.hitters, hitter, emptyTotals), line);
    addTo(getOrAdd(season.pitchers, pitcher, emptyTotals), line);
    if (contact)
      season.contacts.push({
        hitter,
        pitcher,
        ...hands,
        homer: line.homers > 0,
        hit: line.hits > 0,
      });
  }
  return season;
}

/** Assume switch hitters bat opposite the throwing hand. */
function readHands(row: CsvRow) {
  const bats = row.text(appearance.bathand);
  const throws = row.text(appearance.pithand);
  if (!["L", "R", "B"].includes(bats) || !["L", "R"].includes(throws)) return;
  return {
    leftHandedHitter: bats === "L" || (bats === "B" && throws === "R"),
    leftHandedPitcher: throws === "L",
  };
}

function readAppearance(row: CsvRow, contact: boolean, left: boolean) {
  const line = emptyTotals();
  const isGround = row.equals(appearance.hittype, "G");
  // Popup coding varies by season, so pool popups with fly balls.
  const isFly =
    row.equals(appearance.hittype, "F") || row.equals(appearance.hittype, "P");
  line.pa = 1;
  line.left = Number(left);
  if (row.isSet(appearance.othout)) {
    line.ground = Number(isGround);
    line.fly = Number(isFly);
    line.line = Number(row.equals(appearance.hittype, "L"));
  }
  if (!contact) return line;
  line.contact = 1;
  line.homers = Number(row.isSet(appearance.hr));
  line.hits = Number(
    [appearance.single, appearance.double, appearance.triple].some((column) =>
      row.isSet(column),
    ),
  );
  line.groundBalls = Number(isGround);
  line.flyBalls = Number(isFly);
  const side = row.text(appearance.loc).slice(0, 1);
  if (side && (rightSide + leftSide).includes(side)) {
    line.located = 1;
    line.pulled = Number((left ? rightSide : leftSide).includes(side));
  }
  return line;
}
