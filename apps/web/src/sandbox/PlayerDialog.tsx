import { columns, formatStat } from "../playerStats";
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
} from "../components/ui/dialog";
import { Button } from "../components/ui/button";
import { cardTeam } from "@eras/data";
import { role, numbers } from "./format";

export function PlayerDialog({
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
  const historical = activeCard ? cardStats(activeCard, era, true) : {};
  const translated = activeCard ? cardStats(activeCard, era) : {};
  const fields = columns(bat, false).slice(1);
  const comparable = pinned && (pinned.role === "bat") === bat;
  const pinnedStats = comparable ? cardStats(pinned, era) : {};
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
              {bat
                ? numbers(activeCard.pa) +
                  " plate appearances · " +
                  historical.HR +
                  " HR"
                : formatStat("IP", historical.IP) +
                  " IP · " +
                  formatStat("ERA", historical.ERA) +
                  " ERA"}{" "}
              in {activeCard.years.join(", ")}
            </p>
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
