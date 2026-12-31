import type { Ratings } from "./useRatings";

export function RatingsStatus({ ratings }: { ratings: Ratings }) {
  if (!ratings.failed)
    return (
      <p className="px-4 py-2 text-[14px] text-muted" role="status">
        Loading player ratings…
      </p>
    );
  return (
    <p className="px-4 py-2 text-[14px]" role="alert">
      Couldn’t download player ratings.{" "}
      <button onClick={ratings.retry}>Retry</button>
    </p>
  );
}
