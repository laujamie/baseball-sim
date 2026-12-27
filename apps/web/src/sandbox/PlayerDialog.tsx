import {
  type Card,
  target,
  period,
  rates,
  fields,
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
import { role, numbers, fmt } from "./format";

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
  const historical = activeCard ? rates(activeCard, era, true) : [];
  const translated = activeCard ? rates(activeCard, era) : [];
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
              {numbers(activeCard.pa)}{" "}
              {activeCard.role === "bat"
                ? "plate appearances"
                : "batters faced"}{" "}
              across {activeCard.years.join(", ")}
            </p>
            <table>
              <thead>
                <tr>
                  <th>{activeCard.role === "bat" ? "Hitting" : "Allowed"}</th>
                  <th>Historical</th>
                  <th>In {period(era.d)}</th>
                </tr>
              </thead>
              <tbody>
                {fields.map((k, i) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{fmt(historical[i])}</td>
                    <td>{fmt(translated[i])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>Era rates assume league-average opposition.</p>
            {pinned && pinned !== activeCard && (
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
                          {rates(c, era).map((v, k) => (
                            <td key={k}>{fmt(v)}</td>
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
