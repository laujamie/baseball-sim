export type Grouping = { sortedValues: number[]; groupOfRow: Int32Array };

export function groupRows(column: number[]): Grouping {
  const sortedValues = [...new Set(column)].sort((a, b) => a - b);
  const position = new Map(sortedValues.map((value, i) => [value, i]));
  return {
    sortedValues,
    groupOfRow: Int32Array.from(column, (value) => position.get(value)!),
  };
}

/**
 * Removes overlapping group averages by least squares. The normal equations are
 *
 *     [ D   B ] [ main  ]   [ sums of y by main group   ]
 *     [ B'  C ] [ other ] = [ sums of y by other groups ]
 *
 * D is diagonal, so eliminating it leaves a smaller system, C - B' D^-1 B.
 * Making the largest grouping the main one keeps that system smallest.
 */
export class FixedEffects {
  private readonly main: Grouping;
  private readonly others: Grouping[];
  private readonly otherOffsets: number[];
  private readonly rowsPerMainGroup: Float64Array;
  private readonly rowsSharedWithOthers: Float64Array;
  private readonly reduced: CholeskyFactor;

  constructor(main: Grouping, others: Grouping[]) {
    this.main = main;
    this.others = others;
    this.otherOffsets = [];
    let size = 0;
    for (const { sortedValues } of others) {
      this.otherOffsets.push(size);
      size += sortedValues.length;
    }

    const mainSize = main.sortedValues.length;
    this.rowsPerMainGroup = new Float64Array(mainSize);
    this.rowsSharedWithOthers = new Float64Array(mainSize * size);
    const matrix = new Float64Array(size * size);
    for (let row = 0; row < main.groupOfRow.length; row++) {
      const group = main.groupOfRow[row];
      this.rowsPerMainGroup[group]++;
      for (let a = 0; a < others.length; a++) {
        const i = this.otherOffsets[a] + others[a].groupOfRow[row];
        this.rowsSharedWithOthers[group * size + i]++;
        for (let b = 0; b <= a; b++)
          matrix[i * size + this.otherOffsets[b] + others[b].groupOfRow[row]]++;
      }
    }
    const scale = Float64Array.from(
      { length: size },
      (_, i) => matrix[i * size + i],
    );
    this.eliminateMain(matrix, size);
    this.reduced = new CholeskyFactor(matrix, scale);
  }

  private eliminateMain(matrix: Float64Array, size: number) {
    const { rowsPerMainGroup, rowsSharedWithOthers } = this;
    for (let group = 0; group < rowsPerMainGroup.length; group++) {
      const counts = rowsSharedWithOthers.subarray(
        group * size,
        (group + 1) * size,
      );
      const groupsSharingRows: number[] = [];
      counts.forEach((count, i) => {
        if (count) groupsSharingRows.push(i);
      });
      for (const i of groupsSharingRows) {
        const weight = counts[i] / rowsPerMainGroup[group];
        for (const j of groupsSharingRows) {
          if (j > i) break;
          matrix[i * size + j] -= weight * counts[j];
        }
      }
    }
  }

  replaceWithResiduals(
    columns: Float64Array[],
    leadingOtherCount = this.others.length,
  ) {
    for (const column of columns) {
      const effects = this.solveOthersThenMain(
        this.sumByGroup(column, leadingOtherCount),
      );
      this.subtract(column, effects, leadingOtherCount);
      const remaining = this.sumByGroup(column, leadingOtherCount);
      if (largest(remaining.main) > 1e-6 || largest(remaining.other) > 1e-6)
        throw Error("Fixed effects did not converge");
    }
  }

  private sumByGroup(column: Float64Array, leadingOtherCount: number) {
    const { main, others, otherOffsets } = this;
    const last = leadingOtherCount - 1;
    const size = otherOffsets[last] + others[last].sortedValues.length;
    const sums = {
      main: new Float64Array(main.sortedValues.length),
      other: new Float64Array(size),
    };
    addByGroup(sums.main, column, main.groupOfRow, 0);
    for (let i = 0; i < leadingOtherCount; i++)
      addByGroup(sums.other, column, others[i].groupOfRow, otherOffsets[i]);
    return sums;
  }

  private solveOthersThenMain({
    main,
    other,
  }: {
    main: Float64Array;
    other: Float64Array;
  }) {
    const { rowsPerMainGroup, rowsSharedWithOthers } = this;
    const stride = this.reduced.size;
    for (let group = 0; group < main.length; group++) {
      const mean = main[group] / rowsPerMainGroup[group];
      for (let i = 0; i < other.length; i++)
        other[i] -= rowsSharedWithOthers[group * stride + i] * mean;
    }
    this.reduced.solveLeadingRowsInPlace(other);
    for (let group = 0; group < main.length; group++) {
      const explained = unrolledDot(
        rowsSharedWithOthers,
        group * stride,
        other,
        0,
        other.length,
      );
      main[group] = (main[group] - explained) / rowsPerMainGroup[group];
    }
    return { main, other };
  }

  private subtract(
    column: Float64Array,
    effects: { main: Float64Array; other: Float64Array },
    leadingOtherCount: number,
  ) {
    const { main, others, otherOffsets } = this;
    for (let row = 0; row < column.length; row++)
      column[row] -= effects.main[main.groupOfRow[row]];
    for (let i = 0; i < leadingOtherCount; i++) {
      const { groupOfRow } = others[i];
      for (let row = 0; row < column.length; row++)
        column[row] -= effects.other[otherOffsets[i] + groupOfRow[row]];
    }
  }
}

class CholeskyFactor {
  readonly size: number;
  private readonly lowerTriangle: Float64Array;
  private readonly impliedByEarlierColumns: Uint8Array;

  constructor(matrix: Float64Array, scale: Float64Array) {
    const size = scale.length;
    this.size = size;
    this.lowerTriangle = matrix;
    this.impliedByEarlierColumns = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      const row = i * size;
      let pivot = matrix[row + i];
      for (let j = 0; j < i; j++) {
        if (this.impliedByEarlierColumns[j]) {
          matrix[row + j] = 0;
          continue;
        }
        const other = j * size;
        const value =
          (matrix[row + j] - unrolledDot(matrix, row, matrix, other, j)) /
          matrix[other + j];
        matrix[row + j] = value;
        pivot -= value * value;
      }
      const pivotVanished = pivot <= 1e-9 * scale[i];
      if (pivotVanished) this.impliedByEarlierColumns[i] = 1;
      else matrix[row + i] = Math.sqrt(pivot);
    }
  }

  solveLeadingRowsInPlace(x: Float64Array) {
    const { lowerTriangle: lower, impliedByEarlierColumns, size } = this;
    for (let i = 0; i < x.length; i++) {
      const row = i * size;
      x[i] = impliedByEarlierColumns[i]
        ? 0
        : (x[i] - unrolledDot(lower, row, x, 0, i)) / lower[row + i];
    }
    for (let i = x.length - 1; i >= 0; i--) {
      if (impliedByEarlierColumns[i]) continue;
      const row = i * size;
      x[i] /= lower[row + i];
      for (let j = 0; j < i; j++) x[j] -= lower[row + j] * x[i];
    }
  }
}

function unrolledDot(
  a: Float64Array,
  aStart: number,
  b: Float64Array,
  bStart: number,
  length: number,
) {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let i = 0;
  for (; i + 3 < length; i += 4) {
    s0 += a[aStart + i] * b[bStart + i];
    s1 += a[aStart + i + 1] * b[bStart + i + 1];
    s2 += a[aStart + i + 2] * b[bStart + i + 2];
    s3 += a[aStart + i + 3] * b[bStart + i + 3];
  }
  for (; i < length; i++) s0 += a[aStart + i] * b[bStart + i];
  return s0 + s1 + s2 + s3;
}

function addByGroup(
  sums: Float64Array,
  column: Float64Array,
  groupOfRow: Int32Array,
  offset: number,
) {
  for (let row = 0; row < column.length; row++)
    sums[offset + groupOfRow[row]] += column[row];
}

function largest(values: Float64Array) {
  return values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
}
