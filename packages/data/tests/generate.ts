import { writeFileSync } from "node:fs";
import { serializeGameData } from "@eras/data/windows";

writeFileSync(process.env.ERAS_TEST_DATA!, serializeGameData());
