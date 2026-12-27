// The information used here was obtained free of charge from and is copyrighted
// by Retrosheet. Interested parties may contact Retrosheet at www.retrosheet.org.
import data from "../../../data/transitions.json" with { type: "json" };
import { runnerRules, type TransitionData } from "@eras/engine";
export const legacyRules = runnerRules(data as unknown as TransitionData);
