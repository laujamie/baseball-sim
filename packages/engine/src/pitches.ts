import type { Event, Player, Random, Rates } from "./model.ts";

export type Pitch = "B" | "C" | "S" | "F" | "X" | "H";
export type PitchCounts = Record<Pitch, number>;
export type PitchProfile = Omit<PitchCounts, "H"> & {
  ground: number;
  fly: number;
  line: number;
};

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
  function weight(pitch: keyof Omit<PitchCounts, "H">) {
    return row[pitch] * (batter?.[pitch] ?? 1) * (pitcher?.[pitch] ?? 1);
  }
  return {
    B: weight("B"),
    C: weight("C"),
    S: weight("S"),
    F: weight("F"),
    X: weight("X"),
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
  const counts: Count[] = [];
  for (let state = 11; state >= 0; state--) {
    const twoStrikes = state % 3 === 2;
    const afterBall = state >= 9 ? walk : counts[state + 3].endings;
    const afterStrike = twoStrikes ? strikeout : counts[state + 1].endings;
    const pitches = pitchMix(
      rows[state],
      batter.pitchProfile,
      pitcher.pitchProfile,
    );
    const { B, C, S, F, X, H } = pitches;
    const strikes = C + S + (twoStrikes ? 0 : F);
    const advancing = B + strikes + X + H;

    function probability(event: keyof Endings, immediate = 0) {
      const viaBall = B * afterBall[event];
      const viaStrike = strikes * afterStrike[event];
      return (viaBall + viaStrike + immediate) / advancing;
    }
    const endings = {
      BB: probability("BB"),
      K: probability("K"),
      HBP: probability("HBP", H),
      contact: probability("contact", X),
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

function resolveContact(rates: Rates, roll: number): Event {
  for (const event of contactEvents) {
    roll -= rates[event];
    if (roll < 0) return event;
  }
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
  for (let number = 1; number <= 100; number++) {
    const count = counts[balls * 3 + strikes];
    const pitch = drawPitch(count, scale, strikes === 2, random);
    if (record) sequence += pitch;
    let event: Event;
    if (pitch === "X") event = resolveContact(rates, random() * contact);
    else if (pitch === "H") event = "HBP";
    else if (pitch === "B") {
      balls++;
      if (balls < 4) continue;
      event = "BB";
    } else {
      if (pitch === "F" && strikes === 2) continue;
      strikes++;
      if (strikes < 3) continue;
      event = "K";
    }
    return { event, sequence, pitches: number };
  }
  throw Error("Non-terminating plate appearance. Pitch limit exceeded.");
}
