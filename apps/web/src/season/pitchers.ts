export function boxScorePitchers<
  T extends { BF: number; outs: number; R: number },
>(lines: readonly T[], order: readonly number[]) {
  return order
    .map((i) => lines[i])
    .filter((line) => line.BF > 0 || line.outs > 0 || line.R > 0);
}
