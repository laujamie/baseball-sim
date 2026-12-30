import { sum } from "@eras/data/import";

export function addMatrices(a: number[][], b: number[][]) {
  return a.map((row, i) => row.map((value, j) => value + b[i][j]));
}

export function multiply(a: number[][], b: number[][]) {
  return a.map((row) =>
    b[0].map((_, j) => sum(row.map((value, k) => value * b[k][j]))),
  );
}

export function invertByGaussJordan(matrix: number[][]) {
  const size = matrix.length;
  const identityRow = (i: number) =>
    Array.from({ length: size }, (_, j) => (i === j ? 1 : 0));
  const rows = matrix.map((row, i) => [...row, ...identityRow(i)]);
  for (let column = 0; column < size; column++) {
    let best = column;
    for (let i = column + 1; i < size; i++) {
      if (Math.abs(rows[i][column]) > Math.abs(rows[best][column])) best = i;
    }
    const pivotRow = rows[best];
    const pivot = pivotRow[column];
    if (pivot === 0) throw Error("Matrix is singular");
    rows[best] = rows[column];
    rows[column] = pivotRow.map((value) => value / pivot);
    for (let i = 0; i < size; i++) {
      if (i === column) continue;
      const factor = rows[i][column];
      rows[i] = rows[i].map((value, j) => value - factor * rows[column][j]);
    }
  }
  const inverse = rows.map((row) => row.slice(size));
  return inverse;
}
