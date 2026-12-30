import type { CsvRow } from "./csv.ts";

const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz-";
const codeLength = 8;
const digits = new Int8Array(256).fill(-1);
for (let i = 0; i < alphabet.length; i++) digits[alphabet.charCodeAt(i)] = i;

export function playerId(code: string) {
  if (code.length !== codeLength) throw Error("Invalid player code " + code);
  let id = 0;
  for (let i = 0; i < codeLength; i++) {
    const digit = digits[code.charCodeAt(i)] ?? -1;
    if (digit < 0) throw Error("Invalid player code " + code);
    id = id * alphabet.length + digit;
  }
  return id;
}

export function readPlayerId(row: CsvRow, column: number) {
  const start = row.starts[column];
  if (!hasIdentifiedPlayer(row, column))
    throw Error("Invalid player code " + row.text(column));
  let id = 0;
  for (let i = start; i < start + codeLength; i++) {
    const digit = digits[row.bytes[i]];
    if (digit < 0) throw Error("Invalid player code " + row.text(column));
    id = id * alphabet.length + digit;
  }
  return id;
}

export function hasIdentifiedPlayer(row: CsvRow, column: number) {
  return row.ends[column] - row.starts[column] === codeLength;
}
