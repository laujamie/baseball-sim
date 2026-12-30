export function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

export function roundHalfToEven(value: number, digits = 0) {
  const tiesRoundedUp = Math.abs(value).toFixed(digits);
  const extra = 25;
  const isTie = Math.abs(value)
    .toFixed(digits + extra)
    .endsWith("5" + "0".repeat(extra - 1));
  const isOdd = Number(tiesRoundedUp.at(-1)) % 2 === 1;
  const oneStepLower = () =>
    (Number(tiesRoundedUp) - 10 ** -digits).toFixed(digits);
  const size = isTie && isOdd ? oneStepLower() : tiesRoundedUp;
  return Math.sign(value) * Number(size);
}
