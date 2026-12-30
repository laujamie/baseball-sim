import { createHash } from "node:crypto";
import { mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { gameData } from "@eras/data/windows";
import { packGameData } from "./pack.ts";
const assets = "src/generated/public/ratings";
rmSync(assets, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });
const data = packGameData(gameData(), (bytes) => {
  const id = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
  writeFileSync(assets + "/" + id + ".bin", bytes);
  return "ratings/" + id + ".bin";
});
const fonts = (
  [
    "barlow:500:normal",
    "barlow:700:normal",
    "barlow-condensed:800:italic",
  ] as const
)
  .map((item) => {
    const [family, weight, style] = item.split(":");
    const dir = "node_modules/@fontsource/" + family;
    const file = `@fontsource/${family}/files/${family}-latin-${weight}-${style}.woff2`;
    return `/*! ${readFileSync(dir + "/LICENSE", "utf8")} */
@font-face{font-family:${family};font-weight:${weight};font-style:${style};font-display:swap;src:url("${file}") format('woff2')}`;
  })
  .join("\n");
mkdirSync("src/generated", { recursive: true });
writeFileSync("src/generated/retro-data.txt", data);
writeFileSync("src/generated/fonts.css", fonts);
