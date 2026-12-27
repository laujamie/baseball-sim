import {
  pitchingRates,
  lineupSize,
  type SeasonSnapshot,
  type Pick,
} from "@eras/game";
import { Stats } from "./Stats";

export function Players({
  bat,
  run,
  picks,
}: {
  bat: boolean;
  run: SeasonSnapshot;
  picks: Pick[];
}) {
  const rate = (v: number, n: number, d = 3) => (n ? (v / n).toFixed(d) : "—");
  return (
    <>
      <p>
        {bat
          ? "Batting order"
          : "Regular season · ERA estimates earned runs from recorded errors, passed balls and automatic runners. FIP uses this league’s ERA and a constant of " +
            run.fipConstant.toFixed(2) +
            ". RA9 includes all runs."}
      </p>
      <Stats
        head={
          bat
            ? ["Player", "PA", "AVG", "SLG", "HR", "RBI", "R", "BB", "K"]
            : ["Player", "IP", "ERA", "FIP", "RA9", "WHIP", "HR", "BB", "K"]
        }
        rows={(bat ? picks.slice(0, lineupSize) : picks.slice(lineupSize)).map(
          ({ c }, i) => {
            const a = bat ? run.batting[i] : (run.pitching[c.id] ?? {});
            const rates = pitchingRates(a, run.fipConstant);
            return [
              c.name,
              ...(bat
                ? [a.PA, rate(a.H, a.AB), rate(a.TB, a.AB), a.HR, a.RBI, a.R]
                : [
                    Math.floor((a.outs || 0) / 3) + "." + ((a.outs || 0) % 3),
                    rates.era,
                    rates.fip,
                    rate(27 * a.R, a.outs, 2),
                    rate(3 * (a.BB + a.H), a.outs),
                    a.HR || 0,
                  ]),
              a.BB || 0,
              a.K || 0,
            ];
          },
        )}
      />
    </>
  );
}
