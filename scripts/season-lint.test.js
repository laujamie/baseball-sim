import { describe, it } from "node:test";
import { RuleTester } from "oxlint/plugins-dev";
import plugin from "./season-lint.js";

RuleTester.describe = describe;
RuleTester.it = it;
const filename = "packages/game/src/session/save.ts";
new RuleTester().run("no-season-compat", plugin.rules["no-season-compat"], {
  valid: [
    {
      filename,
      code: "const { seed, games, roster } = saved; begin(data, game, seed);",
    },
    {
      filename,
      code: "if (rows.length !== rosterSize) throw Error('Invalid roster');",
    },
    {
      filename: "packages/engine/src/rules.ts",
      code: "const eraRules = data[year];",
    },
  ],
  invalid: [
    "if (saved.version < 3) load(saved);",
    "saved['rulesVersion']",
    "const SAVE_VERSION = 4;",
    "const play = seasonV2;",
    "const { managerRules: rules } = saved;",
    "function migrateRoster(rows) { return rows; }",
    "const output = { 'saveVersion': 1 };",
    "if ('version' in saved) replay(saved);",
    "const selectBatter = (legacyPinchHitting: boolean) => true;",
  ].map((code) => ({ filename, code, errors: 1 })),
});
