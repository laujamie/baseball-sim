/**
 * Build one standalone input per decade from Retrosheet's CSV archives.
 *
 * The information used here was obtained free of charge from and is copyrighted
 * by Retrosheet. Interested parties may contact Retrosheet at
 * "www.retrosheet.org".
 */
import { buildCalendar } from "./calendar.ts";
import { removeTemporaryDailyLogs, splitDailyLogs } from "./daily-logs.ts";
import { buildDecade } from "./decade.ts";
import { downloadEverything } from "./download.ts";
import { writeSource } from "./output.ts";
import { runParallel } from "./parallel.ts";
import { readSeason } from "./season.ts";
import { allDecades, allYears, decadeOf } from "./seasons.ts";

await downloadEverything();
await splitDailyLogs();
writeSource("calendar", await buildCalendar());
const seasons = runParallel(
  new URL("season.ts", import.meta.url),
  readSeason,
  allYears,
);
for (const decade of allDecades) {
  const file = buildDecade(
    decade,
    await Promise.all(
      seasons.filter((_, i) => decadeOf(allYears[i]) === decade),
    ),
  );
  writeSource(`${decade}s`, file);
  console.log(decade, file.cards.length, "cards");
}
removeTemporaryDailyLogs();
