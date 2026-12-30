export function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Round to a number of decimals, sending exact ties to the even digit. Always
 * rounding ties up would bias pooled estimates.
 */
export function round(value: number, digits = 0) {
  const rounded = Math.abs(value).toFixed(digits);
  const extra = 25;
  const isTie = Math.abs(value)
    .toFixed(digits + extra)
    .endsWith("5" + "0".repeat(extra - 1));
  const isOdd = Number(rounded.at(-1)) % 2 === 1;
  // toFixed sends ties up, so an odd last digit belongs one step lower.
  const size =
    isTie && isOdd
      ? (Number(rounded) - 10 ** -digits).toFixed(digits)
      : rounded;
  return Math.sign(value) * Number(size);
}
