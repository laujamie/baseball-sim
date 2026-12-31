import {
  heavyReliefPitches,
  longOutingPitches,
  benchSize,
  inferPositions,
  bullpenSize,
  type History,
} from "@eras/engine";
import type { SeasonClub } from "@eras/data";

const starterRest = 4;
// Interpret the recorded lineup using its historical rules. From 2022
// a listed starting pitcher can also be the team's intentional DH.
const firstPermanentUniversalDHSeason = 2022;

export function opponentManager(
  club: SeasonClub,
  offset: number,
  year: number,
) {
  const { starts, hitters, starters, relievers } = club;
  let game = Math.floor(offset * starts.length);
  const total = relievers.reduce((n, p) => n + p.games, 0);
  // Each relief appearance adds one game of credit across the staff and costs the pitcher one.
  const relief = relievers.map((p) => ({
    p,
    share: p.games / total,
    credit: 0,
  }));
  const byUsage = [...hitters].sort((a, b) => b.pa - a.pa);

  function prepare(
    day: number,
    history: History,
    postseason: boolean,
    useDH = true,
  ) {
    const [index, ...order] = starts[game++ % starts.length];
    function rested(id: number, days: number) {
      const last = history.get(id);
      return !last || day - last.day > days;
    }
    const available = (p: (typeof starters)[number]) => {
      const last = history.get(p.id);
      return (
        !last ||
        rested(p.id, last.pitches >= longOutingPitches ? starterRest : 1)
      );
    };
    const scheduled = starters[index];
    const starter =
      !postseason && available(scheduled)
        ? scheduled
        : (starters.find(available) ?? scheduled);
    const lineup = order.map((i) => hitters[i]);
    // A historical order can come from a park with different DH rules.
    const pitcherSlot = lineup.findIndex((p) => p.id === scheduled.id);
    const battingPitcher =
      year < firstPermanentUniversalDHSeason ? pitcherSlot : -1;
    if (useDH && battingPitcher >= 0) {
      const dh = byUsage.find(
        (h) => !lineup.includes(h) && h.id !== starter.id,
      );
      if (dh) lineup[battingPitcher] = dh;
    }
    const reserved = new Set([starter.id]);
    for (let i = 0; i < starterRest; i++)
      reserved.add(starters[starts[(game + i) % starts.length][0]].id);
    function ready(id: number) {
      const last = history.get(id);
      if (!last) return true;
      if (last.pitches >= longOutingPitches) return rested(id, starterRest);
      return last.pitches < heavyReliefPitches || rested(id, 1);
    }
    const pool = relief.filter(({ p }) => !reserved.has(p.id) && ready(p.id));
    const bullpen = pool
      .sort((a, b) => b.credit + b.share - (a.credit + a.share))
      .slice(0, bullpenSize)
      .map((entry) => entry.p);
    const positions: string[] = inferPositions(lineup, battingPitcher);
    if (!useDH && battingPitcher >= 0) positions[battingPitcher] = "P";
    const bench = [];
    for (const hitter of byUsage) {
      if (
        hitter.pa > 0 &&
        hitter.id !== starter.id &&
        (useDH || !bullpen.some((p) => p.id === hitter.id)) &&
        !lineup.includes(hitter)
      ) {
        bench.push(hitter);
        if (bench.length === benchSize) break;
      }
    }
    return { lineup, positions, bench, starter, bullpen };
  }

  function finish(day: number, history: History, starterId: number) {
    let used = 0;
    for (const entry of relief) {
      if (entry.p.id === starterId || history.get(entry.p.id)?.day !== day)
        continue;
      entry.credit--;
      used++;
    }
    for (const entry of relief) entry.credit += used * entry.share;
  }
  return { prepare, finish };
}
