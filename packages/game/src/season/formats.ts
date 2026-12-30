import type { Calendar } from "@eras/data";

export function postseason(year: number, calendar?: Calendar) {
  const stages: {
    name: string;
    hosts: string;
    days: number[];
    start: number;
    count: number;
  }[] = [];
  let start = 2;
  function add(name: string, hosts: string, count: number) {
    const days = [0];
    for (let i = 1; i < hosts.length; i++) {
      const travel =
        hosts[i] !== hosts[i - 1] &&
        !(year === 2020 && name !== "World Series");
      days.push(days[i - 1] + (travel ? 2 : 1));
    }
    stages.push({ name, hosts, count, days, start });
    start += days.at(-1)! + 2;
  }
  if (year <= 1897) add("Temple Cup", "HHHAAAH", 1);
  if (year === 1900) add("Chronicle-Telegraph Cup", "AAAAA", 1);
  if (year < 1903 || year === 1904 || year === 1994) return stages;
  if (year === 2020) add("Wild Card", "HHH", 8);
  else if (year >= 2022) add("Wild Card", "HHH", 4);
  else if (year >= 2012) add("Wild Card", "H", 2);
  if (year >= 1995 || year === 1981)
    add(
      "Division Series",
      year <= 1997 || year === 2012 ? "AAHHH" : "HHAAH",
      4,
    );
  if (year >= 1969)
    add("League Championship", year < 1985 ? "AAHHH" : "HHAAAHH", 2);
  let pattern = "HHAAAHH";
  if (year === 1903) pattern = "HHHAAAAHH";
  if (year === 1919) pattern = "HHAAAHHAH";
  if (year === 1920) pattern = "HHHAAAAHH";
  if (year === 1921) pattern = "HAHAHAHAH";
  // Early sites varied. Use recorded dates' host order, extending short
  // series to the scheduled maximum if the simulation goes longer.
  const played = calendar?.worldSeries?.hosts ?? "";
  if (year < 1924 && played.startsWith("HAHA") && year !== 1921)
    pattern = "HAHAHAH";
  add(
    "World Series",
    (played + pattern.slice(played.length)).slice(0, pattern.length),
    1,
  );
  return stages;
}

export function wildCards(year: number) {
  if (year >= 2022) return 3;
  if (year >= 2012) return 2;
  if (year >= 1995) return 1;
  return 0;
}
