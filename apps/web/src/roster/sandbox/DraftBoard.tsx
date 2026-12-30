import { teams, cardTeam } from "@eras/data";
import { period, rosterSize, type Data, type DraftMode } from "@eras/game";
import { RotateCw } from "lucide-react";
import "./draftBoard.css";

// Cosmetic reels always land on the offer already saved by the game.
function reel<T>(options: T[], result: T, stride: number) {
  const end = options.indexOf(result);
  return Array.from({ length: 9 }, (_, i) =>
    options.at((end + (i - 8) * stride) % options.length)!,
  );
}

function Pennant({ code }: { code: string }) {
  return (
    <svg className="pennant" viewBox="0 0 102 98" aria-hidden="true">
      <path fill="#9ebddd" d="M8 9h5v87H8z" />
      <circle cx="10.5" cy="7" r="5" fill="#ffd451" />
      <g className="cloth">
        <path fill="#fffef4" d="M13 13h86L82 45l17 32H13z" />
        <path fill="currentColor" d="M18 17h74L77 45l15 28H18z" />
        <path
          fill="#ffd451"
          d="m47 21 2 4 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1zM33 62h28v3H33z"
        />
        <text x="47" y="57" textAnchor="middle" fill="white">
          {code}
        </text>
      </g>
    </svg>
  );
}

export function DraftBoard({
  data,
  offer,
  pick,
  rerolls,
  rolling,
  skip,
  onReroll,
}: {
  data: Data;
  offer: NonNullable<DraftMode["offer"]>;
  pick: number;
  rerolls: number;
  rolling: boolean;
  skip: () => void;
  onReroll: () => void;
}) {
  const { team, source } = offer;
  const clubName = cardTeam({
    team,
    years: data.windows
      .find((w) => w.d === source)!
      .pool.find((c) => c.team === team)!
      .years.slice(-1),
  });
  const clubs = rolling ? reel(Object.keys(teams), team, 7) : [team];
  const eras = rolling
    ? reel(
        data.windows.map((w) => w.d),
        source,
        1,
      )
    : [source];
  return (
    <div className="draftBoard">
      <Pennant code={team} />
      <div className="drawResult">
        <h2 className="sr-only" aria-live="polite">
          {rolling
            ? "Drawing a team and era…"
            : clubName + ", " + period(source)}
        </h2>
        <div className="clubReel" aria-hidden="true">
          <div>
            {clubs.map((code, i) => (
              <span key={i}>{code === team ? clubName : teams[code]}</span>
            ))}
          </div>
        </div>
        <div className="eraReel" aria-hidden="true">
          <div>
            {eras.map((era, i) => (
              <span key={i}>{period(era)}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="drawActions">
        <strong>
          Pick {pick} of {rosterSize}
        </strong>
        {rolling ? (
          <button key="skip" onClick={skip}>
            Skip roll
          </button>
        ) : (
          <button key="reroll" disabled={!rerolls} onClick={onReroll}>
            {rerolls > 0 && <RotateCw size={15} aria-hidden />}
            {rerolls ? "Reroll (" + rerolls + " left)" : "No rerolls left"}
          </button>
        )}
      </div>
      {rolling && (
        <svg className="flyBall" viewBox="0 0 120 44" aria-hidden="true">
          <path fill="#ffd451" d="M0 19h90v6H0zM26 9h64v4H26zm12 22h52v4H38z" />
          <g>
            <circle
              cx="97"
              cy="22"
              r="20"
              fill="#fffef4"
              stroke="#102c57"
              strokeWidth="3"
            />
            <path
              d="M84 7q18 15 0 30M110 7q-18 15 0 30"
              fill="none"
              stroke="#c53943"
              strokeWidth="3"
              strokeDasharray="3 2"
            />
          </g>
        </svg>
      )}
    </div>
  );
}
