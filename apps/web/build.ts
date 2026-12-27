import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gameData } from "@eras/data/windows";
const data = JSON.stringify(gameData()).replaceAll("<", "\\u003c");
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
    const file = readFileSync(
      dir + "/files/" + family + "-latin-" + weight + "-" + style + ".woff2",
    ).toString("base64");
    return (
      "/*! " +
      readFileSync(dir + "/LICENSE", "utf8") +
      " */\n@font-face{font-family:" +
      family +
      ";font-weight:" +
      weight +
      ";font-style:" +
      style +
      ";src:url(data:font/woff2;base64," +
      file +
      ") format('woff2')}"
    );
  })
  .join("\n");
mkdirSync("src/generated", { recursive: true });
writeFileSync("src/generated/retro-data.txt", data);
writeFileSync("src/generated/fonts.css", fonts);
