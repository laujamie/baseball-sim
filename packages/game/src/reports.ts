import { outsPerInning, regulationInnings, type simulate } from "@eras/engine";

type Line = Record<string, number>;

export function fieldingIndependentRuns(line: Line) {
  return 13 * line.HR + 3 * (line.BB + line.HBP) - 2 * line.K;
}

export function fipOffset(league: Line) {
  if (!league.outs) return 0;
  return (
    ((regulationInnings * league.ER - fieldingIndependentRuns(league)) *
      outsPerInning) /
    league.outs
  );
}

export function pitchingRates(line: Line, constant: number) {
  if (!line.outs) return { era: "—", fip: "—" };
  const innings = line.outs / outsPerInning;
  return {
    era: ((regulationInnings * line.ER) / innings).toFixed(2),
    fip: (fieldingIndependentRuns(line) / innings + constant).toFixed(2),
  };
}

const labels: Record<string, string> = {
  K: "Strikeout",
  BB: "Walk",
  HBP: "Hit by pitch",
  HR: "Home run",
  "1B": "Single",
  "2B": "Double",
  "3B": "Triple",
  GO: "Ground ball",
  FO: "Fly ball",
  LO: "Line drive",
  roe: "Reached on error",
  gdp: "Double play",
  sf: "Sacrifice fly",
  sh: "Sacrifice bunt",
  fc: "Fielder’s choice",
  xi: "Interference",
  wp: "Wild pitch",
  pb: "Passed ball",
  bk: "Balk",
  sb2: "Stole second",
  sb3: "Stole third",
  sbh: "Stole home",
  cs2: "Caught stealing",
  cs3: "Caught stealing",
  csh: "Caught stealing",
};

export function playLog({
  plays,
  runningPlays,
  boxes,
}: ReturnType<typeof simulate>) {
  const events = [
    ...plays.map((p, i) => ({ ...p, order: i + 1 })),
    ...runningPlays.map((p) => ({ ...p, order: p.afterPA })),
  ];
  const score = [0, 0];
  return events
    .sort((a, b) => a.order - b.order)
    .map((p) => {
      const wasAhead = score[p.side] > score[1 - p.side];
      score[p.side] += p.scored.length;
      const running = p.tag?.startsWith("pko") ? "Pickoff" : "Baserunning";
      const event =
        labels[p.tag ?? ""] ?? ("event" in p ? labels[p.event] : running);
      return {
        tookLead: !wasAhead && score[p.side] > score[1 - p.side],
        half: (p.side ? "Bot " : "Top ") + p.inning,
        outs: p.outsBefore,
        matchup:
          "batter" in p ? p.batter + " vs " + p.pitcher : boxes[p.side].name,
        event,
        scorers: p.scored.map((r) => boxes[p.side].hitters[r.slot].name),
        score: score.join("–"),
      };
    });
}
