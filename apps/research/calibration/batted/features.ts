import {
  addTo,
  getOrAdd,
  type PitcherStyle,
  playerProfiles,
  profileStyles,
  sum,
} from "@eras/data/import";
import { pitcherStyles } from "@eras/engine";
import {
  type Contact,
  type ContactSeason,
  emptyTotals,
  type PlayerTotals,
} from "./contact.ts";

export const modes = [
  "continuous",
  "binary",
  "one-side",
  "outs",
  "swings",
] as const;
export type Mode = (typeof modes)[number];

/** Model inputs for one season's contact, stored by column. */
export type Features = {
  rows: number;
  base: Float64Array[];
  /** Extra columns for each interaction being tested. */
  candidates: Record<string, Float64Array[]>;
  homer: Float64Array;
  hit: Float64Array;
};

const minimumAppearances = 100;
const priorOpportunities = 200;
const priorOuts = 400;

type Measure = (totals: PlayerTotals) => number;
type Players = Map<string, PlayerTotals>;

/** Describe a season's contact using only the seasons before it. */
export function buildFeatures(
  history: ContactSeason[],
  contacts: Contact[],
  mode: Mode,
): Features {
  const hitters = poolPlayers(history.map((season) => season.hitters));
  const pitchers = poolPlayers(history.map((season) => season.pitchers));
  const rows = contacts.filter(
    ({ hitter, pitcher }) =>
      (pitchers.get(pitcher)?.pa ?? 0) >= minimumAppearances &&
      isEligible(hitters.get(hitter), mode),
  );
  const column = (value: (contact: Contact) => number) =>
    Float64Array.from(rows, value);
  const forHitters = (ratings: Map<string, number>) =>
    column(({ hitter }) => ratings.get(hitter)!);
  const forPitchers = (ratings: Map<string, number>) =>
    column(({ pitcher }) => ratings.get(pitcher)!);

  const tendency = (
    players: Players,
    events: Measure,
    chances: Measure,
    prior = priorOpportunities,
  ) => {
    const ratings = relativeRates(players, events, chances, prior);
    if (mode !== "binary") return ratings;
    // Classify above-average tendencies using prior seasons alone.
    return new Map(
      Array.from(ratings, ([player, value]) => [player, Number(value > 0)]),
    );
  };
  // The outs mode matches the smoothing and denominator of the card profiles.
  const outs: Measure = (t) => t.ground + t.fly + t.line;
  const flies = (players: Players) =>
    mode === "outs"
      ? tendency(players, (t) => t.fly, outs, priorOuts)
      : tendency(
          players,
          (t) => t.flyBalls,
          (t) => t.contact,
        );
  const grounders = (players: Players) =>
    mode === "outs"
      ? tendency(players, (t) => t.ground, outs, priorOuts)
      : tendency(
          players,
          (t) => t.groundBalls,
          (t) => t.contact,
        );

  const hitterFly = forHitters(flies(hitters));
  const pitcherFly = forPitchers(flies(pitchers));
  const hitterGround = forHitters(grounders(hitters));
  const pitcherGround = forPitchers(grounders(pitchers));
  const power = forHitters(
    tendency(
      hitters,
      (t) => t.homers,
      (t) => t.contact,
    ),
  );
  const pitcherContact = forPitchers(
    tendency(
      pitchers,
      mode === "swings" ? (t) => t.X + t.F : (t) => t.X,
      (t) => t.X + t.S + t.F,
    ),
  );
  const pull = forHitters(
    tendency(
      hitters,
      (t) => t.pulled,
      (t) => t.located,
    ),
  );
  const styles = profileStyles(playerProfiles("pitchers", pitchers));
  // The last style is the reference group.
  const styleColumns = pitcherStyles
    .slice(0, -1)
    .map((style: PitcherStyle) =>
      column(({ pitcher }) => Number(styles.get(pitcher) === style)),
    );

  const homers: Measure = (t) => t.homers;
  const contact: Measure = (t) => t.contact;
  const hits: Measure = (t) => t.hits;
  const inPlay: Measure = (t) => t.contact - t.homers;
  // Main effects for each interaction and handedness are in both models.
  const base = [
    column(() => 1),
    column((c) => Number(c.leftHandedHitter)),
    column((c) => Number(c.leftHandedPitcher)),
    column((c) => Number(c.leftHandedHitter === c.leftHandedPitcher)),
    hitterFly,
    pitcherFly,
    hitterGround,
    pitcherGround,
    power,
    pitcherContact,
    pull,
    ...styleColumns,
    forHitters(relativeLogits(hitters, homers, contact, 200)),
    forHitters(relativeLogits(hitters, hits, inPlay, 450)),
    forPitchers(relativeLogits(pitchers, homers, contact, 350)),
    forPitchers(relativeLogits(pitchers, hits, inPlay, 900)),
  ];
  const fly = multiply(hitterFly, pitcherFly);
  const ground = multiply(hitterGround, pitcherGround);
  const candidates: Features["candidates"] = {
    fly: [fly],
    ground: [ground],
    power: [multiply(power, pitcherContact)],
    pull: styleColumns.map((style) => multiply(pull, style)),
  };
  if (mode !== "binary") {
    // A single contrast avoids stacking two correlated adjustments.
    candidates.balance = [
      hitterFly.map(
        (value, i) =>
          ((value - hitterGround[i]) * (pitcherFly[i] - pitcherGround[i])) / 4,
      ),
    ];
    candidates.both = [fly, ground];
  }
  return {
    rows: rows.length,
    base,
    candidates,
    homer: column((c) => Number(c.homer)),
    hit: column((c) => Number(c.hit)),
  };
}

function isEligible(hitter: PlayerTotals | undefined, mode: Mode) {
  if (!hitter || hitter.pa < minimumAppearances) return false;
  // Exclude hitters seen on both sides in the previous seasons.
  return mode !== "one-side" || hitter.left === 0 || hitter.left === hitter.pa;
}

function poolPlayers(seasons: Players[]) {
  const pooled: Players = new Map();
  for (const season of seasons)
    for (const [player, totals] of season)
      addTo(getOrAdd(pooled, player, emptyTotals), totals);
  return pooled;
}

/** Rates steadied with league-average opportunities. */
function smoothedRates(
  players: Players,
  events: Measure,
  chances: Measure,
  prior: number,
) {
  const everyone = [...players.values()];
  const league = sum(everyone.map(events)) / sum(everyone.map(chances));
  const rates = Array.from(
    players,
    ([player, totals]) =>
      [
        player,
        (events(totals) + prior * league) / (chances(totals) + prior),
      ] as const,
  );
  return { league, rates };
}

function relativeRates(...measure: Parameters<typeof smoothedRates>) {
  const { league, rates } = smoothedRates(...measure);
  return new Map(rates.map(([player, rate]) => [player, rate - league]));
}

function relativeLogits(...measure: Parameters<typeof smoothedRates>) {
  const { league, rates } = smoothedRates(...measure);
  const logit = (rate: number) => Math.log(rate / (1 - rate));
  return new Map(
    rates.map(([player, rate]) => [player, logit(rate) - logit(league)]),
  );
}

function multiply(a: Float64Array, b: Float64Array) {
  return a.map((value, i) => value * b[i]);
}
