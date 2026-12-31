import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "../components/ui/dialog";

export function Header({ phase, home }: { phase: string; home: () => void }) {
  return (
    <header className="bg-ink text-white">
      <div className="w-[min(1180px,94%)] flex items-center gap-3 flex-wrap justify-between min-h-17 max-[601px]:min-h-14 max-[681px]:py-2 mx-auto">
        <button
          className="flex items-center gap-1.5 flex-wrap headline text-[29px] max-[601px]:text-[23px] border-0 bg-transparent p-0 text-white enabled:hover:bg-transparent enabled:hover:text-gold"
          onClick={home}
          aria-label="Baseball Eras home"
        >
          <svg
            className="max-[681px]:hidden"
            width="55"
            height="36"
            viewBox="0 0 55 36"
            aria-hidden="true"
          >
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
        </button>
        <div className="flex items-center gap-3 flex-wrap max-[681px]:gap-2">
          <span className="text-[#bed2f5] max-[951px]:hidden" id="phase">
            {phase}
          </span>
          <button
            className="border-0 bg-transparent p-0 text-white enabled:hover:bg-transparent enabled:hover:text-gold"
            onClick={home}
          >
            Home
          </button>
          <Guide />
        </div>
      </div>
    </header>
  );
}
export function Guide() {
  return (
    <Dialog>
      <DialogTrigger
        className="[border:1px_solid_#6983ae] text-white bg-transparent text-[14px] hover:bg-highlight hover:text-blue max-[601px]:px-[9px] max-[601px]:py-[7px]"
        id="help"
      >
        How to play
      </DialogTrigger>
      <DialogContent id="guide">
        <DialogTitle>How to play</DialogTitle>
        <h3>Build a roster</h3>
        <p>
          Choose a league era to set the style of play and the teams you face.
          In Draft, choose one of three random managers first. Then pick one
          player from a random team and era each round. You have three rerolls
          for the whole draft. You can spend one of them to replace all three
          manager options before choosing. Picks are final. In Small Market,
          each player costs 1 to 5 points based on their projection in your
          league era, and the whole roster shares one budget. In Sandbox, mix
          players from any decade. Select a roster slot to fill it, or use “Fill
          open slots” to pick players from your league era automatically. Select
          a player’s name to compare their historical rates with your league.
        </p>
        <h3>Set the order</h3>
        <p>
          Set a batting order for each opposing starter hand. Optimize selects
          nine eligible hitters with the highest combined projected OPS. Both
          orders share the same roster. Copy replaces the selected order.
          Arrange your five starters. Put your closer first in the bullpen and
          your setup pitcher second. The manager handles pitching changes and
          rest. Choose four bench hitters for your 26-player roster. Higher
          pitch counts make hits more likely. Hitters strike out less often when
          they face the same pitcher again. Managers weigh the matchup, score,
          runners and remaining bench before pinch-hitting in any inning. Steals
          and sacrifice bunts depend on the score, inning, outs, matchup and
          each player’s history. The manager can pinch-hit with a reserve who
          covers the same position. Any hitter can replace the DH. When pitchers
          bat, your pitcher hits ninth and your DH moves to the bench.
        </p>
        <h3>Choose your opposition</h3>
        <p>
          Single season uses historical batting orders and pitchers from one
          year in your era. Each player has individual ratings. All-decade teams
          feature the players who saw the most action for each club across the
          decade. Both modes draw a year when your chosen club played. Only that
          year’s National and American League teams compete. All-decade teams
          fill open spots with players from the same era. Historical splits
          reflect only games with recorded matchups.
        </p>
        <h3>Win the pennant</h3>
        <p>
          Starting the season locks your roster. Your club plays its recorded
          schedule for the selected year. Check the Playoffs tab for that
          season’s qualifying rules and series lengths. Select a series to
          review each game. Your browser saves your roster and season
          automatically.
        </p>
      </DialogContent>
    </Dialog>
  );
}
