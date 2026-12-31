export function columns(bat: boolean, historical: boolean, side?: "L" | "R") {
  if (!bat && side) return ["BF", "K%", "BB%", "K-BB%", "HR%", "H%"];
  if (bat)
    return ["PA", "AVG", "OBP", "SLG", "OPS", historical ? "HR" : "HR/600"];
  return [
    "IP",
    ...(historical ? ["ERA"] : []),
    "FIP",
    "WHIP",
    "K/9",
    "BB/9",
    "HR/9",
  ];
}
export function direction(field: string) {
  return [
    "Player",
    "Cost",
    "H%",
    "HR%",
    "BB%",
    "ERA",
    "FIP",
    "WHIP",
    "BB/9",
    "HR/9",
  ].includes(field)
    ? 1
    : -1;
}
export function inningsPitched(outs: number) {
  return Math.floor(outs / 3) + "." + (outs % 3);
}
export function formatStat(field: string, n: number) {
  if (!Number.isFinite(n)) return "—";
  if (field === "IP") return inningsPitched(Math.round(n * 3));
  if (["AVG", "OBP", "SLG", "OPS"].includes(field))
    return n.toFixed(3).replace(/^0\./, ".");
  if (field === "BF" || field === "PA" || field === "HR")
    return n.toLocaleString("en-US");
  if (field.endsWith("%")) return n.toFixed(1) + "%";
  return n.toFixed(field === "HR/600" ? 1 : 2);
}
