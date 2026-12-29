import { columns, formatStat } from "@/lib/playerStats";
import {
  type Card,
  target,
  period,
  cardStats,
  cardKey,
  type Slot,
  type Setup,
} from "@eras/game";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cardTeam } from "@eras/data";
import { role, numbers } from "./format";

export function PlayerDialog({
  side,
  era,
  activeCard,
  pinned,
  setPinned,
  setActiveCard,
  add,
  action,
  rows,
  selectedSlot,
}: {
  side?: "L" | "R";
  era: Setup["era"];
  activeCard: Card | null;
  pinned: Card | null;
  setPinned: (c: Card | null) => void;
  setActiveCard: (c: Card | null) => void;
  add: (c: Card) => void;
  action: (c: Card) => string;
  rows: Slot[];
  selectedSlot: number;
}) {
  const pinLabel = pinned ? "Pin this card instead" : "Pin to compare";
  const slot = rows[selectedSlot];
  const bat = activeCard?.role === "bat";
  const historical = activeCard ? cardStats(activeCard, era, true, side) : {};
  const translated = activeCard ? cardStats(activeCard, era, false, side) : {};
  const workload = bat ? historical.PA + " PA" : historical.BF + " BF";
  const detail = bat
    ? numbers(activeCard?.pa ?? 0) +
      " plate appearances · " +
      historical.HR +
      " HR"
    : formatStat("IP", historical.IP) +
      " IP · " +
      formatStat("ERA", historical.ERA) +
      " ERA";
  const running = activeCard?.tendencies;
  const catcher = running?.catcher;
  const pitching =
    activeCard && activeCard.role !== "bat"
      ? activeCard.holdRunners
      : undefined;
  const fields = columns(bat, false, side).slice(1);
  const comparable = pinned && (pinned.role === "bat") === bat;
  const pinnedStats = comparable ? cardStats(pinned, era, false, side) : {};
  return (
    <Dialog
      open={!!activeCard}
      onOpenChange={(v) => {
        if (!v) setActiveCard(null);
      }}
    >
      <DialogContent>
        {activeCard && (
          <>
            <DialogTitle>{activeCard.name}</DialogTitle>
            <DialogDescription>
              {cardTeam(activeCard)} / {role(activeCard)} /{" "}
              {period(activeCard.source)}
            </DialogDescription>
            <p>
              {side
                ? "vs " + side + (bat ? "HP · " : "HB · ") + workload
                : detail}{" "}
              in {activeCard.years.join(", ")}
            </p>
            {bat &&
              running?.attempts !== undefined &&
              running.stolen !== undefined && (
                <p>
                  Steals across all clubs, {period(activeCard.source)} ·{" "}
                  {running.attempts
                    ? `${running.stolen} of ${running.attempts} (${((100 * running.stolen) / running.attempts).toFixed(1)}%)`
                    : "No attempts"}
                </p>
              )}
            {bat && catcher && (
              <p>
                Caught stealing as catcher, all clubs,{" "}
                {period(activeCard.source)} ·{" "}
                {catcher.attempts
                  ? `${catcher.caught} of ${catcher.attempts} (${((100 * catcher.caught) / catcher.attempts).toFixed(1)}%)`
                  : "No attempts"}
                {catcher.attemptRatio !== undefined && (
                  <>
                    <br />
                    Steal attempts against ·{" "}
                    {Math.round(catcher.attemptRatio * 100)}% of expected
                  </>
                )}
              </p>
            )}
            {pitching && (
              <p>
                Caught stealing while pitching, all clubs,{" "}
                {period(activeCard.source)} ·{" "}
                {pitching.attempts
                  ? `${pitching.caught} of ${pitching.attempts} (${((100 * pitching.caught) / pitching.attempts).toFixed(1)}%)`
                  : "No attempts"}
                {pitching.attemptRatio !== undefined && (
                  <>
                    <br />
                    Steal attempts against ·{" "}
                    {Math.round(pitching.attemptRatio * 100)}% of expected
                  </>
                )}
              </p>
            )}
            <table>
              <thead>
                <tr>
                  <th>{activeCard.role === "bat" ? "Hitting" : "Pitching"}</th>
                  <th>Historical</th>
                  <th>In {period(era.d)}</th>
                </tr>
              </thead>
              <tbody>
                {fields.map((k) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{formatStat(k, historical[k])}</td>
                    <td>{formatStat(k, translated[k])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              The projection is for this stint against an average opponent in
              your chosen era. Short stints draw more on the player’s career,
              especially the seasons closest to this card.
            </p>
            {comparable && pinned !== activeCard && (
              <div className="comparison">
                <h3>In {period(era.d)}</h3>
                {[activeCard, pinned].map((c) => (
                  <div key={cardKey(c)}>
                    <strong>{c.name}</strong> {c.team} / {period(c.source)} /{" "}
                    {role(c)}
                  </div>
                ))}
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Card</th>
                        {fields.map((f) => (
                          <th key={f}>{f}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[activeCard, pinned].map((c, i) => (
                        <tr key={cardKey(c)}>
                          <td>{i ? "Pinned" : "Current"}</td>
                          {fields.map((k) => (
                            <td key={k}>
                              {formatStat(k, (i ? pinnedStats : translated)[k])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <button
              className="wide"
              onClick={() => {
                setPinned(pinned === activeCard ? null : activeCard);
                setActiveCard(null);
              }}
            >
              {pinned === activeCard ? "Unpin card" : pinLabel}
            </button>{" "}
            <Button
              className="primary wide"
              disabled={
                target(rows, activeCard, selectedSlot) < 0 ||
                slot?.c === activeCard
              }
              onClick={() => add(activeCard)}
            >
              {action(activeCard)}{" "}
              {rows[target(rows, activeCard, selectedSlot)]?.pos}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
