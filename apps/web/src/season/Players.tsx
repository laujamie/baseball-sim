import { inningsPitched, formatStat } from "../playerStats";
import {
  pitchingRates,
  slashLine,
  lineupSize,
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
  const rate = (v: number, n: number, d = 3) => (n ? (v / n).toFixed(d) : "—");
  return (
    <>
      <p>
        {bat
          ? "Batting order and bench"
          : "ERA estimates earned runs. RA9 includes all runs. FIP focuses on strikeouts, walks, hit batters and home runs."}
      </p>
      <Stats
        head={
          bat
            ? [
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
              ]
            : ["Player", "IP", "ERA", "FIP", "RA9", "WHIP", "HR", "BB", "K"]
        }
        rows={picks
          .filter((p) => (p.c.role === "bat") === bat)
          .map(({ c }, i) => {
            const a = bat ? stats.batting[i] : (stats.pitching[c.id] ?? {});
            const slash = bat
              ? Object.entries(slashLine(a)).map(([name, value]) =>
                  formatStat(name, value),
                )
              : [];
            const rates = pitchingRates(a, run.fipConstant);
            return [
              bat && i >= lineupSize ? c.name + " (BN)" : c.name,
              ...(bat
                ? [a.PA, ...slash, a.HR, a.RBI, a.R]
                : [
                    inningsPitched(a.outs || 0),
                    rates.era,
                    rates.fip,
                    rate(27 * a.R, a.outs, 2),
                    rate(3 * (a.BB + a.H), a.outs, 2),
                    a.HR || 0,
                  ]),
              a.BB || 0,
              a.K || 0,
            ];
          })}
      />
    </>
  );
}
