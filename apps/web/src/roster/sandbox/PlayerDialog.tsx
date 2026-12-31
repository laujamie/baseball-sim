import type { RosterAction } from "./Sandbox";
import { columns, formatStat } from "@/lib/playerStats";
import {
  type Card,
  period,
  cardStats,
  cardKey,
  catchingRuns,
  rangeRuns,
  speedRuns,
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
import { role, numbers, signed } from "./format";
import { RatingsStatus } from "../RatingsStatus";
import type { Ratings } from "../useRatings";

const styleLabels = {
  whiff: "Swinging strikes",
  called: "Called strikes",
  ground: "Ground balls",
  fly: "Fly balls",
  control: "Control",
  contact: "Contact",
};

const change = (ratio: number) => signed(100 * (ratio - 1)) + "%";
// Logs from these decades name only the starting catcher.
const startsOnly = (source: number) => source >= 1960 && source < 2000;

// Rendered only once ratings load. Reading them any earlier throws, and a
// separate component stops the compiler from hoisting those reads.
function CardStats({
  side,
  era,
  activeCard,
  pinned,
}: {
  side?: "L" | "R";
  era: Setup["era"];
  activeCard: Card;
  pinned: Card | null;
}) {
  const bat = activeCard.role === "bat";
  const historical = cardStats(activeCard, era, true, side);
  const translated = cardStats(activeCard, era, false, side);
  const workload =
    !historical.PA && !historical.BF
      ? "No recorded matchups"
      : formatStat(bat ? "PA" : "BF", bat ? historical.PA : historical.BF) +
        (bat ? " PA" : " BF");
  const detail = bat
    ? numbers(activeCard.pa) +
      " plate appearances · " +
      formatStat("HR", historical.HR) +
      " HR"
    : formatStat("IP", historical.IP) +
      " IP · " +
      formatStat("ERA", historical.ERA) +
      " ERA";
  const running = bat ? activeCard.tendencies : undefined;
  const catcher = running?.catcher;
  const receiving = catcher?.receiving;
  const glove = catchingRuns(activeCard, era);
  const speed = running?.speed;
  const legs = speedRuns(activeCard);
  const range = rangeRuns(activeCard);
  const pitching = !bat ? activeCard.holdRunners : undefined;
  const fields = columns(bat, false, side).slice(1);
  const pinnedStats =
    pinned && pinned !== activeCard && (pinned.role === "bat") === bat
      ? cardStats(pinned, era, false, side)
      : null;
  return (
    <>
      <p>
        {side ? "vs " + side + (bat ? "HP · " : "HB · ") + workload : detail} in{" "}
        {activeCard.years.join(", ")}
      </p>
      {!side && activeCard.scorebook.incomplete && (
        <p>
          Historical stats with incomplete records are shown as —. Missing
          fields include {activeCard.scorebook.incomplete.join(", ")}.
        </p>
      )}
      {running && (
        <p>
          Steals across all clubs, {period(activeCard.source)} ·{" "}
          {running.attempts
            ? `${running.stolen} of ${running.attempts} (${((100 * running.stolen) / running.attempts).toFixed(1)}%)`
            : "No recorded attempts"}
        </p>
      )}
      {speed && legs !== undefined && (
        <p>
          Speed · {signed(legs)} runs per 162 games compared with an average
          runner
          <br />
          {speed.chances
            ? `Took an extra base on ${numbers(speed.taken)} of ${numbers(speed.chances)} chances, ${period(activeCard.source)}`
            : "Estimated from steals and triples"}
        </p>
      )}
      {range !== undefined && (
        <p>
          Outfield range · {signed(range)} runs per 162 games compared with an
          average outfielder, based on speed
        </p>
      )}
      {receiving && glove !== undefined && (
        <p>
          Catching · {signed(glove)} runs over 130 starts compared with an
          average catcher
          <br />
          Strikeouts {change(receiving.K)} · Walks {change(receiving.BB)} · Wild
          pitches and passed balls {change(receiving.passes)}
          <br />
          {numbers(receiving.starts)} starts at catcher,{" "}
          {period(activeCard.source)}
        </p>
      )}
      {catcher && (
        <p>
          Caught stealing{" "}
          {startsOnly(activeCard.source)
            ? "in games started at catcher"
            : "as catcher"}
          , all clubs, {period(activeCard.source)} ·{" "}
          {catcher.attempts
            ? `${catcher.caught} of ${catcher.attempts} (${((100 * catcher.caught) / catcher.attempts).toFixed(1)}%)`
            : "No recorded attempts"}
          <br />
          Steal attempts against · {Math.round(catcher.attemptRatio * 100)}% of
          expected
        </p>
      )}
      {pitching && activeCard.pitchProfile?.style && (
        <p>Pitching style · {styleLabels[activeCard.pitchProfile.style]}</p>
      )}
      {pitching && (
        <p>
          Caught stealing while pitching, all clubs, {period(activeCard.source)}{" "}
          ·{" "}
          {pitching.attempts
            ? `${pitching.caught} of ${pitching.attempts} (${((100 * pitching.caught) / pitching.attempts).toFixed(1)}%)`
            : "No recorded attempts"}
          <br />
          Steal attempts against · {Math.round(pitching.attemptRatio * 100)}% of
          expected
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>{bat ? "Hitting" : "Pitching"}</th>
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
        The projection is for this stint against an average opponent in your
        chosen era. Short stints draw more on the player’s career, especially
        the seasons closest to this card.
      </p>
      {pinned && pinnedStats && (
        <div className="text-[14px] [&_:is(td,_th)]:p-1.5">
          <h3>In {period(era.d)}</h3>
          {[activeCard, pinned].map((c) => (
            <div key={cardKey(c)}>
              <strong>{c.name}</strong> {c.team} / {period(c.source)} /{" "}
              {role(c)}
            </div>
          ))}
          <div className="overflow-auto mt-3">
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
    </>
  );
}

export function PlayerDialog({
  side,
  ratings,
  showCost,
  era,
  activeCard,
  pinned,
  setPinned,
  setActiveCard,
  action,
}: {
  side?: "L" | "R";
  ratings: Ratings;
  showCost: boolean;
  era: Setup["era"];
  activeCard: Card | null;
  pinned: Card | null;
  setPinned: (c: Card | null) => void;
  setActiveCard: (c: Card | null) => void;
  action: (c: Card) => RosterAction;
}) {
  if (!activeCard) return null;
  const { label, position, apply } = action(activeCard);
  const pinLabel = pinned ? "Pin this card instead" : "Pin to compare";
  const rated = [activeCard, pinned].every(
    (c) => !c || ratings.detailed.has(c.source),
  );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) setActiveCard(null);
      }}
    >
      <DialogContent>
        <DialogTitle>{activeCard.name}</DialogTitle>
        <DialogDescription>
          {cardTeam(activeCard)} / {role(activeCard)} /{" "}
          {period(activeCard.source)}
          {showCost && " / Cost " + activeCard.costs[era.d]}
        </DialogDescription>
        {rated ? (
          <CardStats
            side={side}
            era={era}
            activeCard={activeCard}
            pinned={pinned}
          />
        ) : (
          <RatingsStatus ratings={ratings} />
        )}
        <button
          className="mt-4.5"
          onClick={() => {
            setPinned(pinned === activeCard ? null : activeCard);
            setActiveCard(null);
          }}
        >
          {pinned === activeCard ? "Unpin card" : pinLabel}
        </button>{" "}
        <Button
          variant="primary"
          className="mt-4.5"
          disabled={!apply}
          onClick={apply}
        >
          {label} {position}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
