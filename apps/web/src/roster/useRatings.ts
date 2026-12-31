import { useEffect, useReducer, useState, useSyncExternalStore } from "react";
import type { GameSource } from "../gameData";

// Load ratings for the cards on screen first. When browsing every era, fetch
// the rest one at a time so decoding never holds up the page for long.
export function useRatings(
  source: GameSource,
  wanted: number[],
  everyEra: boolean,
) {
  "use memo";
  const detailed = useSyncExternalStore(source.subscribe, source.detailed);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let current = true;
    async function load() {
      await source.details(wanted);
      if (!everyEra) return;
      for (const { d } of source.data.windows) {
        if (!current) return;
        await source.details([d]);
      }
    }
    load().then(
      () => current && setFailed(false),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [source, wanted, everyEra, attempt]);
  return { detailed, failed, retry };
}

export type Ratings = ReturnType<typeof useRatings>;
