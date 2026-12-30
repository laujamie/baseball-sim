import { inningsPitched, formatStat } from "../lib/playerStats";
import {
  pitchingRates,
  slashLine,
  type SeasonSnapshot,
  type Pick,
} from "@eras/game";
import { Stats } from "./Stats";

export function Players({
  postseason,
  bat,
  run,
  picks,
}: {
  postseason: boolean;
  bat: boolean;
  run: SeasonSnapshot;
  picks: Pick[];
}) {
  const stats = postseason ? run.postseason : run;
  if (bat) {
    const hitters = picks.filter(({ c }) => c.role === "bat");
    const lines = hitters.map(({ c }, i) => ({
      name: c.name,
      line: stats.batting[i],
    }));
    for (const { c } of picks) {
      if (c.role === "bat") continue;
      const line = stats.pitcherBatting[c.id];
      if (line) lines.push({ name: c.name + " (P)", line });
    }
    const rows = lines.map(({ name, line }) => {
      const slash = Object.entries(slashLine(line)).map(([name, value]) =>
        formatStat(name, value),
      );
      return [
        name,
        line.PA,
        ...slash,
        line.HR,
        line.RBI,
        line.R,
        line.BB,
        line.K,
      ];
    });
    return (
      <>
        <p>Batting totals including pinch hitters and pitchers</p>
        <Stats
          head={[
            "Player",
            "PA",
            "AVG",
            "OBP",
            "SLG",
            "OPS",
            "HR",
            "RBI",
            "R",
            "BB",
            "K",
          ]}
          rows={rows}
        />
      </>
    );
  }

  const pitchers = picks.filter(({ c }) => c.role !== "bat");
  const rows = pitchers.map(({ c }) => {
    const line = stats.pitching[c.id];
    if (!line) return [c.name, "0.0", "—", "—", "—", "—", 0, 0, 0];
    const { outs, R, H, HR, BB, K } = line;
    const { era, fip } = pitchingRates(line, run.fipConstant);
    const ra9 = outs ? ((27 * R) / outs).toFixed(2) : "—";
    const whip = outs ? ((3 * (BB + H)) / outs).toFixed(2) : "—";
    return [c.name, inningsPitched(outs), era, fip, ra9, whip, HR, BB, K];
  });
  return (
    <>
      <p>
        ERA estimates earned runs. RA9 includes all runs. FIP focuses on
        strikeouts, walks, hit batters and home runs.
      </p>
      <Stats
        head={["Player", "IP", "ERA", "FIP", "RA9", "WHIP", "HR", "BB", "K"]}
        rows={rows}
      />
    </>
  );
}
