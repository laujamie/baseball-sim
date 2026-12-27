import { gamesPerSeason, type Mode } from "@eras/game";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../components/ui/dialog";

export function Header({
  phase,
  mode,
  change,
}: {
  phase: string;
  mode: Mode;
  change: (m: Mode) => void;
}) {
  return (
    <header>
      <div>
        <div className="brand">
          <svg width="55" height="36" viewBox="0 0 55 36" aria-hidden="true">
            <path fill="#ffce45" d="M4 9h29v4H10zm-4 7h28v4H7zm10 7h21v4H16z" />
            <g transform="rotate(27 35 18)">
              <circle cx="35" cy="18" r="16" fill="white" />
              <path
                d="M24 7Q37 18 24 29M46 7Q33 18 46 29"
                fill="none"
                stroke="#2458ba"
                strokeWidth="3"
                strokeDasharray="1.4 1.5"
              />
            </g>
          </svg>
          Baseball Eras
        </div>
        <div className="row">
          <div className="modes" aria-label="Game mode">
            {(["sandbox", "franchise"] as const).map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => change(m)}
              >
                {m === "sandbox" ? "Sandbox" : "Franchise"}
              </button>
            ))}
          </div>
          <span id="phase">{phase}</span>
          <Dialog>
            <DialogTrigger id="help">How to play</DialogTrigger>
            <DialogContent id="guide">
              <DialogTitle>How to play</DialogTitle>
              <h3>Build a roster</h3>
              <p>
                In Sandbox, mix players from different decades. The simulation
                era sets league conditions and your opponents. Select a roster
                slot to fill it. Select a name in the explorer to compare
                historical rates with your chosen league. In Franchise, choose a
                club and era to fill your roster. Select any name to bring in an
                eligible player from another team. Some positions may start with
                a player from outside your franchise.
              </p>
              <h3>Set the order</h3>
              <p>
                Arrange your nine hitters and five starters. Put your closer
                first in the bullpen and your setup pitcher second. The manager
                handles pitching changes and rest.
              </p>
              <h3>Choose your opposition</h3>
              <p>
                Representative teams include regulars and reserves from one
                season. The simulation era also determines how often runners
                steal, take extra bases and score on hits. All-decade opponents
                use each club’s busiest players across the era. A different seed
                gives you a new simulation.
              </p>
              <h3>Win the pennant</h3>
              <p>
                Starting the season locks your roster. Play {gamesPerSeason}{" "}
                games and finish in the top four to qualify for two
                best-of-seven rounds. This browser saves one season per mode
                when local storage is available.
              </p>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </header>
  );
}
