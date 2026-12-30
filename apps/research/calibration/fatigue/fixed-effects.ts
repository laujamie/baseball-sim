/** Rows labeled by group, such as the pitcher in each plate appearance. */
export type Grouping = {
  /** Sorted distinct values. */
  values: number[];
  /** Each row's position in `values`. */
  groups: Int32Array;
};

export function groupRows(column: number[]): Grouping {
  const values = [...new Set(column)].sort((a, b) => a - b);
  const position = new Map(values.map((value, i) => [value, i]));
  return {
    values,
    groups: Int32Array.from(column, (value) => position.get(value)!),
  };
}

/**
 * Remove group averages for several overlapping groupings at once, by least
 * squares.
 *
 * With one indicator column per group, the normal equations are
 *
 *     [ D   B ] [ main  ]   [ sums of y by main group   ]
 *     [ B'  C ] [ other ] = [ sums of y by other groups ]
 *
 * Each row belongs to one main group, so D is diagonal. Eliminating it leaves
 * (C - B' D^-1 B) other = ..., a much smaller system. Making the largest
 * grouping the main one keeps that system as small as possible.
 */
export class FixedEffects {
  private readonly main: Grouping;
  private readonly others: Grouping[];
  /** Where each of the other groupings begins in the reduced system. */
  private readonly offsets: number[];
  /** Rows in each main group, the diagonal of D. */
  private readonly mainCounts: Float64Array;
  /** Rows shared by each main group and each other group, the matrix B. */
  private readonly shared: Float64Array;
  private readonly reduced: Cholesky;

  constructor(main: Grouping, others: Grouping[]) {
    this.main = main;
    this.others = others;
    this.offsets = [];
    let size = 0;
    for (const { values } of others) {
      this.offsets.push(size);
      size += values.length;
    }

    const mainSize = main.values.length;
    this.mainCounts = new Float64Array(mainSize);
    this.shared = new Float64Array(mainSize * size);
    const matrix = new Float64Array(size * size);
    for (let row = 0; row < main.groups.length; row++) {
      const group = main.groups[row];
      this.mainCounts[group]++;
      for (let a = 0; a < others.length; a++) {
        const i = this.offsets[a] + others[a].groups[row];
        this.shared[group * size + i]++;
        for (let b = 0; b <= a; b++)
          matrix[i * size + this.offsets[b] + others[b].groups[row]]++;
      }
    }
    const scale = Float64Array.from(
      { length: size },
      (_, i) => matrix[i * size + i],
    );
    this.eliminateMain(matrix, size);
    this.reduced = new Cholesky(matrix, scale);
  }

  /** Subtract B' D^-1 B, visiting only the groups that share rows. */
  private eliminateMain(matrix: Float64Array, size: number) {
    const { mainCounts, shared } = this;
    for (let group = 0; group < mainCounts.length; group++) {
      const counts = shared.subarray(group * size, (group + 1) * size);
      const present: number[] = [];
      counts.forEach((count, i) => {
        if (count) present.push(i);
      });
      for (const i of present) {
        const weight = counts[i] / mainCounts[group];
        for (const j of present) {
          if (j > i) break;
          matrix[i * size + j] -= weight * counts[j];
        }
      }
    }
  }

  /**
   * Replace each column with its residuals. Uses the main grouping and the
   * first `otherCount` others, so nested models can share a factorization.
   */
  residualize(columns: Float64Array[], otherCount = this.others.length) {
    for (const column of columns) {
      const effects = this.solve(this.sumByGroup(column, otherCount));
      this.subtract(column, effects, otherCount);
      const remaining = this.sumByGroup(column, otherCount);
      if (largest(remaining.main) > 1e-6 || largest(remaining.other) > 1e-6)
        throw Error("Fixed effects did not converge");
    }
  }

  private sumByGroup(column: Float64Array, otherCount: number) {
    const { main, others, offsets } = this;
    const last = otherCount - 1;
    const size = offsets[last] + others[last].values.length;
    const sums = {
      main: new Float64Array(main.values.length),
      other: new Float64Array(size),
    };
    addByGroup(sums.main, column, main.groups, 0);
    for (let i = 0; i < otherCount; i++)
      addByGroup(sums.other, column, others[i].groups, offsets[i]);
    return sums;
  }

  /** Solve for the other effects, then substitute them back for the main ones. */
  private solve({ main, other }: { main: Float64Array; other: Float64Array }) {
    const { mainCounts, shared } = this;
    const stride = this.reduced.size;
    for (let group = 0; group < main.length; group++) {
      const mean = main[group] / mainCounts[group];
      for (let i = 0; i < other.length; i++)
        other[i] -= shared[group * stride + i] * mean;
    }
    this.reduced.solve(other);
    for (let group = 0; group < main.length; group++) {
      const explained = dot(shared, group * stride, other, 0, other.length);
      main[group] = (main[group] - explained) / mainCounts[group];
    }
    return { main, other };
  }

  private subtract(
    column: Float64Array,
    effects: { main: Float64Array; other: Float64Array },
    otherCount: number,
  ) {
    const { main, others, offsets } = this;
    for (let row = 0; row < column.length; row++)
      column[row] -= effects.main[main.groups[row]];
    for (let i = 0; i < otherCount; i++) {
      const { groups } = others[i];
      for (let row = 0; row < column.length; row++)
        column[row] -= effects.other[offsets[i] + groups[row]];
    }
  }
}

/** Factor a symmetric matrix as L L', overwriting its lower triangle with L. */
class Cholesky {
  readonly size: number;
  private readonly lower: Float64Array;
  /**
   * Indicators that others already determine, such as the last hand once every
   * pitcher is known. Their pivots vanish and their effects are set to zero.
   */
  private readonly redundant: Uint8Array;

  constructor(matrix: Float64Array, scale: Float64Array) {
    const size = scale.length;
    this.size = size;
    this.lower = matrix;
    this.redundant = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      const row = i * size;
      let pivot = matrix[row + i];
      for (let j = 0; j < i; j++) {
        if (this.redundant[j]) {
          matrix[row + j] = 0;
          continue;
        }
        const other = j * size;
        const value =
          (matrix[row + j] - dot(matrix, row, matrix, other, j)) /
          matrix[other + j];
        matrix[row + j] = value;
        pivot -= value * value;
      }
      if (pivot <= 1e-9 * scale[i]) this.redundant[i] = 1;
      else matrix[row + i] = Math.sqrt(pivot);
    }
  }

  /** Solve in place. A shorter vector uses only the leading rows and columns. */
  solve(x: Float64Array) {
    const { lower, redundant, size } = this;
    for (let i = 0; i < x.length; i++) {
      const row = i * size;
      x[i] = redundant[i]
        ? 0
        : (x[i] - dot(lower, row, x, 0, i)) / lower[row + i];
    }
    for (let i = x.length - 1; i >= 0; i--) {
      if (redundant[i]) continue;
      const row = i * size;
      x[i] /= lower[row + i];
      for (let j = 0; j < i; j++) x[j] -= lower[row + j] * x[i];
    }
  }
}

/** Multiply matching entries and add them up, four at a time for speed. */
function dot(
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
  groups: Int32Array,
  offset: number,
) {
  for (let row = 0; row < column.length; row++)
    sums[offset + groups[row]] += column[row];
}

function largest(values: Float64Array) {
  return values.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
}
