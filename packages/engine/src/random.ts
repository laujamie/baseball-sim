import type { Random } from "./model.ts";
const seedRange = 2 ** 32;
export function drawSeed(random: Random) {
  return Math.floor(random() * seedRange);
}

// Mulberry32
export function seeded(seed: number): Random {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("Use a uint32 seed");
  let state = seed;
  return () => {
    let t = (state = (state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / seedRange;
  };
}
