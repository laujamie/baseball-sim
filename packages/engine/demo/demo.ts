import { writeFileSync } from "node:fs";
import { simulate, events, type Bases } from "@eras/engine";
import { era, teams } from "./fixtures.ts";

const { boxes, plays, seed } = simulate(
  teams,
  era,
  Number(process.argv[2] ?? 42),
);
const title = boxes.map((b) => b.name + " " + b.runs).join("  ·  ");
console.log(title, "— seed", seed);
function table(rows: Record<string, number | string>[]) {
  const cols = Object.keys(rows[0]);
  return (
    "<div><table><tr>" +
    cols.map((c) => "<th>" + c + "</th>").join("") +
    "</tr>" +
    rows
      .map(
        (row) =>
          "<tr>" +
          cols.map((c) => "<td>" + row[c] + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</table></div>"
  );
}
const line = boxes.map((b) => ({
  ...Object.fromEntries(
    boxes[0].innings.map((_, i) => ["I" + (i + 1), b.innings[i] ?? "–"]),
  ),
  R: b.runs,
  H: b.hitters.reduce((s, h) => s + h.H, 0),
}));
let html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>
body{max-width:920px;margin:36px auto;padding:0 16px;font:15px/1.55 system-ui;background:#faf8f0;color:#173932}
small,h3{color:#99602b;letter-spacing:.08em;text-transform:uppercase}
h1{font: bold 38px Georgia}h2{margin-top:32px}div{overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:5px 8px;text-align:right;border-bottom:1px solid #d5ddd6;white-space:nowrap}
th:first-child,td:first-child{text-align:left}th{background:#17493e;color:white}
summary{cursor:pointer;padding:9px}details{border-bottom:1px solid #ccd6cb}
details[open]{padding:8px;background:white}b{color:#963f1c}p{max-width:76ch}
</style><small>Baseball Eras / Exhibition / Seed ${seed}</small><h1>${title}</h1>
${table(line.map((l, i) => ({ Club: boxes[i].name, ...l })))}
<p>Fictional clubs and rates. Open any play to see runners, matchup probabilities and the random draw. Pitchers change after fixed batter counts. The final reliever finishes the game.</p>
<a href="#plays">Jump to play-by-play ↓</a>`;
for (const b of boxes) {
  const pitching = b.pitchers
    .filter((p) => p.BF)
    .map(({ name, outs, ...stats }) => ({
      name,
      IP: Math.floor(outs / 3) + "." + (outs % 3),
      ...stats,
    }));
  console.table(b.hitters);
  console.table(pitching);
  html +=
    "<h2>" +
    b.name +
    "</h2>" +
    table(b.hitters) +
    "<h3>Pitching</h3>" +
    table(pitching);
}
html += '<h2 id="plays">Play by play</h2>';
for (const [i, p] of plays.entries()) {
  const names = boxes[p.side].hitters;
  const runners = (bases: Bases) =>
    bases
      .map((r, j) => (r ? j + 1 + "B " + names[r.slot].name : ""))
      .filter(Boolean)
      .join(", ") || "empty";
  if (!i || plays[i - 1].side !== p.side)
    html +=
      "<h3>" +
      (p.side ? "Bottom" : "Top") +
      " " +
      p.inning +
      " · " +
      boxes[p.side].name +
      "</h3>";
  const start = events
    .slice(0, events.indexOf(p.event))
    .reduce((a, e) => a + p.rates[e], 0);
  const pct = (n: number) => (n * 100).toFixed(2) + "%";
  let outcome: string = p.event;
  if (p.dp) outcome = "Grounded into double play";
  else if (p.sf) outcome = "Sacrifice fly";
  html += `<details><summary>${p.batter} vs ${p.pitcher} · <strong>${outcome}</strong> ${p.scored.length ? "<b>+" + p.scored.length + " runs</b>" : ""} · ${p.score.join("–")}</summary>
  <p>Before · ${p.outsBefore} out · ${runners(p.before)}<br>After · ${p.outs} out · ${p.outs === 3 ? "side retired" : runners(p.bases)}</p>
  ${p.scored.length ? "Scored · " + p.scored.map((r) => names[r.slot].name).join(", ") : ""}
  <p>Draw ${pct(p.roll)} fell in the ${p.event} range ${pct(start)} to ${pct(start + p.rates[p.event])}. ${p.advances.length ? "Additional draws for runner movement or outs · " + p.advances.map(pct).join(", ") : ""}</p>
  ${table([Object.fromEntries(events.map((e) => [e, pct(p.rates[e])]))])}</details>`;
}
writeFileSync(new URL("../../../game.html", import.meta.url), html + "</html>");
console.log(plays.length, "plate appearances · Open game.html");
