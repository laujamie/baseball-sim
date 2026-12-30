import type { Event, Player, Random, Rates } from "./model.ts";

export type Pitch = "B" | "C" | "S" | "F" | "X" | "H";
export type PitchCounts = Record<Pitch, number>;
export const pitcherStyles = [
  "whiff",
  "called",
  "ground",
  "fly",
  "control",
  "contact",
] as const;
type PitcherStyle = (typeof pitcherStyles)[number];
type StyleEffects = Partial<Record<PitcherStyle, number>>;

export type PitchProfile = Omit<PitchCounts, "H"> & {
  // Half the centered difference in fly and ground shares among batted outs.
  flyGroundBalance?: number;
  style?: PitcherStyle;
  KByStyle?: StyleEffects;
  BBByStyle?: StyleEffects;
  ground: number;
  fly: number;
  line: number;
};

const ballsForWalk = 4;
const strikesForOut = 3;
const maxPitchesPerAppearance = 100;

// The table groups counts by balls, with strikes varying fastest.
function countIndex(balls: number, strikes: number) {
  return balls * strikesForOut + strikes;
}
const countStates = ballsForWalk * strikesForOut;
const firstThreeBallCount = countIndex(ballsForWalk - 1, 0);

// A count can eventually end in a walk, strikeout, hit batter or contact.
type Endings = { BB: number; K: number; HBP: number; contact: number };
const walk = { BB: 1, K: 0, HBP: 0, contact: 0 };
const strikeout = { BB: 0, K: 1, HBP: 0, contact: 0 };
type Count = {
  pitches: PitchCounts;
  afterBall: Endings;
  afterStrike: Endings;
  endings: Endings;
};

function pitchMix(
  row: PitchCounts,
  batter?: PitchProfile,
  pitcher?: PitchProfile,
): PitchCounts {
  return {
    B: row.B * (batter?.B ?? 1) * (pitcher?.B ?? 1),
    C: row.C * (batter?.C ?? 1) * (pitcher?.C ?? 1),
    S: row.S * (batter?.S ?? 1) * (pitcher?.S ?? 1),
    F: row.F * (batter?.F ?? 1) * (pitcher?.F ?? 1),
    X: row.X * (batter?.X ?? 1) * (pitcher?.X ?? 1),
    H: row.H,
  };
}

// Work backwards from 3–2. A two-strike foul repeats the same count, so
// it changes the number of pitches but not the eventual outcome probabilities.
export function pitchMatchup(
  rows: PitchCounts[],
  batter: Player,
  pitcher: Player,
) {
  const counts = Array<Count>(countStates);
  for (let state = countStates - 1; state >= 0; state--) {
    // A ball advances one group of counts. A strike advances one slot.
    const twoStrikes = state % strikesForOut === strikesForOut - 1;
    const afterBall =
      state >= firstThreeBallCount
        ? walk
        : counts[state + strikesForOut].endings;
    const afterStrike = twoStrikes ? strikeout : counts[state + 1].endings;
    const pitches = pitchMix(
      rows[state],
      batter.pitchProfile,
      pitcher.pitchProfile,
    );
    const { B, C, S, F, X, H } = pitches;
    const strikeWeight = C + S + (twoStrikes ? 0 : F);
    const advancing = B + strikeWeight + X + H;

    const endings = {
      BB: (B * afterBall.BB + strikeWeight * afterStrike.BB) / advancing,
      K: (B * afterBall.K + strikeWeight * afterStrike.K) / advancing,
      HBP: (B * afterBall.HBP + strikeWeight * afterStrike.HBP + H) / advancing,
      contact:
        (B * afterBall.contact + strikeWeight * afterStrike.contact + X) /
        advancing,
    };
    counts[state] = { pitches, afterBall, afterStrike, endings };
  }
  return counts;
}

// Scale each possible continuation by its eventual outcomes. This preserves
// the projected PA rates without drawing an outcome before the first pitch.
function continuation(odds: Endings, scale: Endings) {
  return (
    odds.BB * scale.BB +
    odds.K * scale.K +
    odds.HBP * scale.HBP +
    odds.contact * scale.contact
  );
}

function drawPitch(
  count: Count,
  scale: Endings,
  twoStrikes: boolean,
  random: Random,
): Pitch {
  const { B, C, S, F, X, H } = count.pitches;
  const ball = B * continuation(count.afterBall, scale);
  const strike = continuation(count.afterStrike, scale);
  const called = C * strike;
  const swinging = S * strike;
  const foul = F * (twoStrikes ? continuation(count.endings, scale) : strike);
  const hitBatter = H * scale.HBP;
  const contact = X * scale.contact;
  const total = ball + called + swinging + foul + hitBatter + contact;
  let roll = random() * total;
  if ((roll -= ball) < 0) return "B";
  if ((roll -= called) < 0) return "C";
  if ((roll -= swinging) < 0) return "S";
  if ((roll -= foul) < 0) return "F";
  if ((roll -= hitBatter) < 0) return "H";
  return "X";
}

const contactEvents = ["1B", "2B", "3B", "HR", "GO", "FO", "LO"] as const;

// Direct field access keeps this frequent draw cheap. Preserve contactEvents
// order so a seeded roll always selects the same outcome.
function resolveContact(rates: Rates, roll: number): Event {
  if ((roll -= rates["1B"]) < 0) return "1B";
  if ((roll -= rates["2B"]) < 0) return "2B";
  if ((roll -= rates["3B"]) < 0) return "3B";
  if ((roll -= rates.HR) < 0) return "HR";
  if ((roll -= rates.GO) < 0) return "GO";
  if ((roll -= rates.FO) < 0) return "FO";
  if ((roll -= rates.LO) < 0) return "LO";
  return contactEvents.findLast((event) => rates[event] > 0)!;
}

export function pitchAppearance(
  counts: Count[],
  rates: Rates,
  random: Random,
  record = true,
) {
  const baseline = counts[0].endings;
  const contact =
    rates["1B"] +
    rates["2B"] +
    rates["3B"] +
    rates.HR +
    rates.GO +
    rates.FO +
    rates.LO;
  const scale = {
    BB: rates.BB / baseline.BB,
    K: rates.K / baseline.K,
    HBP: rates.HBP / baseline.HBP,
    contact: contact / baseline.contact,
  };
  let balls = 0;
  let strikes = 0;
  let sequence = "";
  for (let number = 1; number <= maxPitchesPerAppearance; number++) {
    const count = counts[countIndex(balls, strikes)];
    const twoStrikes = strikes === strikesForOut - 1;
    const pitch = drawPitch(count, scale, twoStrikes, random);
    if (record) sequence += pitch;
    let event: Event;
    if (pitch === "X") event = resolveContact(rates, random() * contact);
    else if (pitch === "H") event = "HBP";
    else if (pitch === "B") {
      balls++;
      if (balls < ballsForWalk) continue;
      event = "BB";
    } else {
      if (pitch === "F" && twoStrikes) continue;
      strikes++;
      if (strikes < strikesForOut) continue;
      event = "K";
    }
    return { event, sequence, pitches: number };
  }
  throw Error("Non-terminating plate appearance. Pitch limit exceeded.");
}
