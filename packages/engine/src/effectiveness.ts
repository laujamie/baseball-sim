import model from "./pitch-effects.json" with { type: "json" };
import type { Rates } from "./model.ts";

// The fitted points are averages within pitch-count bands. Interpolate
// between them and hold the endpoints constant outside observed support.
export function workloadEffect(starter: boolean, pitches: number) {
  const curve = (starter ? model.starter : model.reliever).workload;
  let left = curve[0];
  if (pitches <= left.pitches) return left;
  for (let index = 1; index < curve.length; index++) {
    const right = curve[index];
    if (pitches <= right.pitches) {
      const fraction =
        (pitches - left.pitches) / (right.pitches - left.pitches);
      return {
        nonHR: left.nonHR + fraction * (right.nonHR - left.nonHR),
        HR: left.HR + fraction * (right.HR - left.HR),
      };
    }
    left = right;
  }
  return left;
}

export function familiarityEffect(starter: boolean, previous: number) {
  const shifts = (starter ? model.starter : model.reliever).strikeoutByMeeting;
  return shifts[Math.min(previous, shifts.length - 1)];
}

// Absolute probability shifts exchange mass with batted outs. Preserve the
// mix within each group and keep impossible events impossible on custom teams.
export function liveRates(
  base: Rates,
  workload: { nonHR: number; HR: number },
  familiarity: number,
): Rates {
  const outs = base.GO + base.FO + base.LO;
  if (!outs) return base;
  const hits = base["1B"] + base["2B"] + base["3B"];
  const strikeoutChange = base.K ? Math.max(-base.K, familiarity) : 0;
  const homerChange = base.HR ? Math.max(-base.HR, workload.HR) : 0;
  const hitChange = hits ? Math.max(-hits, workload.nonHR) : 0;
  const change = strikeoutChange + homerChange + hitChange;
  // Even an extreme custom matchup must retain a path to an out.
  const scale = change > outs / 2 ? outs / 2 / change : 1;
  const outShare = Math.max(0, 1 - (change * scale) / outs);
  const hitShare = hits ? 1 + (hitChange * scale) / hits : 1;
  return {
    K: base.K + strikeoutChange * scale,
    BB: base.BB,
    HBP: base.HBP,
    "1B": base["1B"] * hitShare,
    "2B": base["2B"] * hitShare,
    "3B": base["3B"] * hitShare,
    HR: base.HR + homerChange * scale,
    GO: base.GO * outShare,
    FO: base.FO * outShare,
    LO: base.LO * outShare,
  };
}
